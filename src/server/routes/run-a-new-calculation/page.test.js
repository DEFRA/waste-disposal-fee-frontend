import { calculationNameError, nameMessages } from './page.js'

describe('#calculationNameError', () => {
  test.each([
    'lettersand1234',
    '99 characters sentence written to test functionality of textbox in an application',
    'spaces btwn      characters123',
    'onlyaplhabeticCHARACTERS',
    '1234567890',
    'a'.repeat(100),
    ' June run '
  ])('Should accept "%s"', (name) => {
    expect(calculationNameError(name)).toBeNull()
  })

  test.each([
    [undefined, nameMessages.empty],
    ['', nameMessages.empty],
    ['   ', nameMessages.empty],
    [['June', 'July'], nameMessages.empty],
    ['a'.repeat(101), nameMessages.tooLong],
    ['$'.repeat(101), nameMessages.tooLong],
    ['$pec!#lCharact£$%', nameMessages.notAlphanumeric],
    ['June_run', nameMessages.notAlphanumeric],
    ['June-run', nameMessages.notAlphanumeric],
    ['Juné', nameMessages.notAlphanumeric]
  ])('Should refuse %j with "%s"', (name, expected) => {
    expect(calculationNameError(name)).toBe(expected)
  })
})
