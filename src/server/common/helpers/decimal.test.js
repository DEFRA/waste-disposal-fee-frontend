import { readDecimal } from './decimal.js'

describe('#readDecimal', () => {
  test.each([
    ['2870.000', '2870.000', false],
    [' 1,000 ', '1000', false],
    ['+5', '5', false],
    ['.5', '.5', false],
    ['-1.5', '1.5', true],
    ['-0.000', '0.000', false]
  ])('Should read %j', (value, size, isNegative) => {
    expect(readDecimal(value)).toEqual({ size, isNegative })
  })

  test.each(['', 'NA', '£1', '1.2.3', '-', '.', '1e5'])(
    'Should refuse %j, which is not a decimal number',
    (value) => {
      expect(() => readDecimal(value)).toThrow('is not a decimal number')
    }
  )
})
