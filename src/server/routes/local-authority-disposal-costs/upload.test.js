import { readFileSync } from 'node:fs'

import { readCsv } from '#/server/common/csv-upload/read-csv.js'
import { localAuthorityDisposalCostsUpload } from './upload.js'

const testFile = (name) =>
  new Uint8Array(readFileSync(new URL(`./test-files/${name}`, import.meta.url)))

/**
 * What the .NET frontend's LapcapCsvFileHelper gave for each test file, run
 * with CsvHelper 33.1.0. Records are as its uploading
 * page sent them, with each total cost's digits as text.
 */
const dotnetResults = JSON.parse(
  readFileSync(
    new URL('./test-files/dotnet-results.json', import.meta.url),
    'utf8'
  )
)

describe('#localAuthorityDisposalCostsUpload', () => {
  describe('Reading a file', () => {
    test.each(Object.entries(dotnetResults))(
      'Should read %s as the .NET frontend does',
      (name, { contentErrors, records }) => {
        const result = readCsv(
          testFile(name),
          localAuthorityDisposalCostsUpload.columns
        )

        expect(result.contentErrors).toEqual(contentErrors)
        if (records) {
          expect(result.records).toEqual(records)
        }
      }
    )
  })

  describe('#saveRequest', () => {
    test("Should send the file's costs for the year", () => {
      const records = [
        { country: 'England', material: 'Glass', totalCost: '1.50' }
      ]

      expect(
        localAuthorityDisposalCostsUpload.saveRequest({
          filename: 'costs.csv',
          relativeYear: 2026,
          records
        })
      ).toEqual({ filename: 'costs.csv', relativeYear: 2026, values: records })
    })
  })

  describe('#readSaveRequest', () => {
    const request = {
      filename: 'costs.csv',
      relativeYear: 2026,
      values: [{ country: 'England', material: 'Glass', totalCost: '-1000.50' }]
    }

    test('Should accept what the uploading page sends, keeping only the fields it knows', () => {
      expect(
        localAuthorityDisposalCostsUpload.readSaveRequest({
          ...request,
          extra: true,
          values: [{ ...request.values[0], extra: true }]
        })
      ).toEqual(request)
    })

    test.each([
      ['nothing', undefined],
      [
        'a year that is not a whole number',
        { ...request, relativeYear: '2026' }
      ],
      ['no values', { ...request, values: undefined }],
      [
        'a cost as a JSON number, whose digits could have changed',
        { ...request, values: [{ ...request.values[0], totalCost: 1.5 }] }
      ],
      [
        'a cost that is not a plain decimal number',
        { ...request, values: [{ ...request.values[0], totalCost: '£1' }] }
      ],
      [
        'a value without a nation',
        { ...request, values: [{ material: 'Glass', totalCost: '1' }] }
      ]
    ])('Should refuse a request with %s', (_case, body) => {
      expect(
        localAuthorityDisposalCostsUpload.readSaveRequest(body)
      ).toBeUndefined()
    })
  })
})
