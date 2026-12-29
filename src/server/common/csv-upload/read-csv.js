import { CsvError, parse } from 'csv-parse/sync'

/**
 * Reads an uploaded CSV file the way the .NET frontend did with CsvHelper,
 * with the same messages, so both frontends treat a file the same while they
 * both run. Its tests pin that behaviour against the .NET frontend's results.
 */

const byteOrderMarks = [
  { bytes: [0xef, 0xbb, 0xbf], encoding: 'utf-8' },
  { bytes: [0xff, 0xfe], encoding: 'utf-16le' },
  { bytes: [0xfe, 0xff], encoding: 'utf-16be' }
]

const csvOptions = {
  record_delimiter: ['\r\n', '\n', '\r'],
  relax_column_count: true
}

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
 * Reads the file only to number its rows. CsvHelper counts CRLF as one line
 * break even inside quotes, where csv-parse counts two, so every line break
 * is made LF first.
 * @returns the row each record ends on, and the row a CSV error is on
 */
function rowNumbers(text) {
  const rows = []

  try {
    parse(text.replace(/\r\n?/g, '\n'), {
      ...csvOptions,
      on_record: (_record, { lines }) => {
        rows.push(lines)
        return null
      }
    })
    return { rows }
  } catch (error) {
    if (!(error instanceof CsvError)) {
      throw error
    }

    // CsvHelper gives the row an unclosed quote runs to, the end of the file
    const errorRow =
      error.code === 'CSV_QUOTE_NOT_CLOSED'
        ? (text.match(/\r\n|\r|\n/g)?.length ?? 0) + 1
        : error.lines
    return { rows, errorRow }
  }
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
  const normalised = header.map(normaliseHeader)

  return columns
    .filter(({ name }) => !normalised.includes(normaliseHeader(name)))
    .map(({ name }) => `Header '${name}' is missing.`)
}

class MissingHeadersError extends Error {
  constructor(messages) {
    super(messages.join(' '))
    this.messages = messages
  }
}

/**
 * @param {Uint8Array} bytes - the uploaded file
 * @param {Array<{ name: string, key: string }>} columns - the header each
 * value is read from, and the key it's returned under
 * @returns { records, contentErrors }: a record for each row with a value
 * for every column, and an error for each row without. A file that can't be
 * read, or is missing a header, gives no records.
 */
export function readCsv(bytes, columns) {
  const text = decode(bytes)
  const { rows, errorRow } = rowNumbers(text)
  const records = []
  const rowErrors = []
  let recordIndex = 0
  let columnIndexes

  function readRecord(record) {
    const row = rows[recordIndex++]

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

    records.push(
      Object.fromEntries(
        columns.map(({ key }, column) => [key, record[columnIndexes[column]]])
      )
    )
  }

  try {
    parse(text, {
      ...csvOptions,
      on_record: (record) => {
        readRecord(record)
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
        contentErrors: [`Row ${errorRow} could not be read.`, ...rowErrors]
      }
    }

    throw error
  }

  return { records, contentErrors: rowErrors }
}
