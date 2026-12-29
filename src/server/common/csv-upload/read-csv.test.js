import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { readCsv } from './read-csv.js'

const testFiles = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'test-files'
)

/**
 * What the .NET frontend's DefaultParametersCsvFileHelper gave for each test
 * file, run with CsvHelper 33.1.0
 */
const dotnetResults = JSON.parse(
  readFileSync(path.join(testFiles, 'dotnet-results.json'), 'utf8')
)

const columns = [
  { name: 'Parameter Unique Ref', key: 'id' },
  { name: 'Parameter Value', key: 'value' }
]

function testFile(name) {
  return new Uint8Array(readFileSync(path.join(testFiles, name)))
}

describe('#readCsv', () => {
  test.each(Object.entries(dotnetResults))(
    'Should read %s as the .NET frontend does',
    (name, expected) => {
      expect(readCsv(testFile(name), columns)).toEqual(expected)
    }
  )

  test('Should read the values under each header, whatever the column order', () => {
    const csv = new TextEncoder().encode(
      'Notes,Parameter Value,Parameter Unique Ref\nfirst,1,COMC-AL\n'
    )

    expect(readCsv(csv, columns)).toEqual({
      records: [{ id: 'COMC-AL', value: '1' }],
      contentErrors: []
    })
  })

  test('Should say which headers are missing, in order', () => {
    const csv = new TextEncoder().encode('Ref,Value\nCOMC-AL,1\n')

    expect(readCsv(csv, columns)).toEqual({
      records: [],
      contentErrors: [
        "Header 'Parameter Unique Ref' is missing.",
        "Header 'Parameter Value' is missing."
      ]
    })
  })
})
