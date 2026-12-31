import { attachmentHeader } from './content-disposition.js'

describe('#attachmentHeader', () => {
  test.each([
    [
      '12-June run_Results File_20260601.csv',
      `attachment; filename="12-June run_Results File_20260601.csv"; filename*=UTF-8''12-June%20run_Results%20File_20260601.csv`
    ],
    [
      'Résultats "1".csv',
      `attachment; filename="R_sultats _1_.csv"; filename*=UTF-8''R%C3%A9sultats%20%221%22.csv`
    ],
    [
      "it's (1).csv",
      `attachment; filename="it's (1).csv"; filename*=UTF-8''it%27s%20%281%29.csv`
    ]
  ])('Should download %s', (fileName, expected) => {
    expect(attachmentHeader(fileName)).toBe(expected)
  })
})
