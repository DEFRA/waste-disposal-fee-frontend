import { CsvError, parse } from 'csv-parse/sync'

/**
 * Reads an uploaded CSV file the way the .NET frontend did with CsvHelper,
 * with the same messages, so both frontends treat a file the same while they
 * both run. Its tests pin that behaviour against the .NET frontend's results.
 * Unlike .NET, it gives the last row for a quote that isn't closed, where
 * .NET gives the row after it.
 */

const byteOrderMarks = [
  { bytes: Buffer.from('efbbbf', 'hex'), encoding: 'utf-8' },
  { bytes: Buffer.from('fffe', 'hex'), encoding: 'utf-16le' },
  { bytes: Buffer.from('feff', 'hex'), encoding: 'utf-16be' }
]

/**
 * @returns the file's text: UTF-8 unless it starts with a UTF-16 byte order
 * mark, with bytes that don't decode replaced
 */
function decode(bytes) {
  const { encoding } =
    byteOrderMarks.find((mark) =>
      mark.bytes.every((byte, index) => bytes[index] === byte)
    ) ?? byteOrderMarks[0]

  return new TextDecoder(encoding).decode(bytes)
}

/**
 * Headers match whatever their case, spaces, underscores and hyphens.
 */
function normaliseHeader(header) {
  return header.toLowerCase().replace(/[ _-]/g, '')
}

function isBlank(record) {
  return record.every((field) => field.trim() === '')
}

function missingHeaderErrors(header, columns) {
  const normalised = new Set(header.map(normaliseHeader))

  return columns
    .filter(({ name }) => !normalised.has(normaliseHeader(name)))
    .map(({ name }) => `Header '${name}' is missing.`)
}

class MissingHeadersError extends Error {
  constructor(messages) {
    super(messages.join(' '))
    this.messages = messages
  }
}

/**
 * Thrown by a column's read function when it can't read the value. Its
 * message is shown to the user, and the row is left out.
 */
export class CsvValueError extends Error {}

/**
 * @returns { values } with each value read by its column's read function,
 * or { error } with the message when one can't be read
 */
function readValues(textRecord, columns) {
  try {
    return {
      values: Object.fromEntries(
        columns.map(({ key, read }) => [
          key,
          read ? read(textRecord[key], textRecord) : textRecord[key]
        ])
      )
    }
  } catch (error) {
    if (!(error instanceof CsvValueError)) {
      throw error
    }

    return { error: error.message }
  }
}

/**
 * @param {Uint8Array} bytes - the uploaded file
 * @param {Array<{ name: string, key: string, read?: Function }>} columns -
 * the header each value is read from, the key it's returned under, and
 * optionally a function that reads its text (and the row's other text, by
 * key) into a value or throws a CsvValueError
 * @returns { records, contentErrors }: a record for each row whose values
 * can all be read, and an error for each row that can't. A file that can't
 * be read, or is missing a header, gives no records.
 */
export function readCsv(bytes, columns) {
  // Every line break is made LF, as csv-parse counts a CRLF in quotes as two
  // lines
  const text = decode(bytes).replace(/\r\n?/g, '\n')
  const records = []
  const rowErrors = []
  let columnIndexes

  function readRecord(record, row) {
    if (isBlank(record)) {
      return
    }

    if (!columnIndexes) {
      const headerErrors = missingHeaderErrors(record, columns)
      if (headerErrors.length > 0) {
        throw new MissingHeadersError(headerErrors)
      }

      const normalised = record.map(normaliseHeader)
      columnIndexes = columns.map(({ name }) =>
        normalised.indexOf(normaliseHeader(name))
      )
      return
    }

    if (columnIndexes.some((index) => index >= record.length)) {
      rowErrors.push(`Row ${row} does not have a value for every column.`)
      return
    }

    const textRecord = Object.fromEntries(
      columns.map(({ key }, column) => [key, record[columnIndexes[column]]])
    )
    const { values, error } = readValues(textRecord, columns)
    if (error) {
      rowErrors.push(error)
    } else {
      records.push(values)
    }
  }

  try {
    parse(text, {
      relaxColumnCount: true,
      onRecord: (record, { lines }) => {
        readRecord(record, lines)
        return null
      }
    })
  } catch (error) {
    if (error instanceof MissingHeadersError) {
      return { records: [], contentErrors: error.messages }
    }

    if (error instanceof CsvError) {
      return {
        records: [],
        contentErrors: [
          `Row ${Number(error.lines)} could not be read.`,
          ...rowErrors
        ]
      }
    }

    throw error
  }

  return { records, contentErrors: rowErrors }
}
