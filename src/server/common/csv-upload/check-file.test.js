import { fileErrorMessages, fileErrors, maxFileBytes } from './check-file.js'

function file(filename, size = 10) {
  return { filename, bytes: new Uint8Array(size) }
}

describe('#fileErrors', () => {
  test('Should ask for a file when none was chosen', () => {
    expect(fileErrors(undefined)).toEqual([fileErrorMessages.notSelected])
  })

  test.each(['parameters.csv', 'PARAMETERS.CSV', 'a.b.Csv'])(
    'Should accept %s',
    (filename) => {
      expect(fileErrors(file(filename))).toEqual([])
    }
  )

  test.each(['parameters.txt', 'parameters.csv.xlsx', 'parameters', 'csv'])(
    'Should refuse %s, which is not a CSV file',
    (filename) => {
      expect(fileErrors(file(filename))).toEqual([fileErrorMessages.notCsv])
    }
  )

  test('Should accept a file of exactly 50KB', () => {
    expect(fileErrors(file('parameters.csv', maxFileBytes))).toEqual([])
  })

  test('Should refuse a file over 50KB', () => {
    expect(fileErrors(file('parameters.csv', maxFileBytes + 1))).toEqual([
      fileErrorMessages.tooBig
    ])
  })

  test('Should give both errors for a file that is too big and not a CSV file', () => {
    expect(fileErrors(file('parameters.txt', maxFileBytes + 1))).toEqual([
      fileErrorMessages.notCsv,
      fileErrorMessages.tooBig
    ])
  })
})
