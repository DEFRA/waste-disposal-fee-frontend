import { formatDecimal, formatMoney, formatPercent } from './format-decimal.js'

describe('#formatMoney', () => {
  test.each([
    ['2870.000', '£2,870.00'],
    ['0.000', '£0.00'],
    ['-1.000', '-£1.00'],
    ['999999999.990', '£999,999,999.99'],
    ['1.005', '£1.01'],
    ['-1.005', '-£1.01'],
    ['-0.001', '-£0.00'],
    ['-0.000', '£0.00'],
    [' 1,000 ', '£1,000.00'],
    ['+5', '£5.00'],
    ['.5', '£0.50']
  ])('Should show %s as %s', (value, expected) => {
    expect(formatMoney(value)).toBe(expected)
  })

  test('Should refuse a value that is not a decimal number', () => {
    expect(() => formatMoney('NA')).toThrow('is not a decimal number')
  })
})

describe('#formatPercent', () => {
  test.each([
    ['12.500', '12.50%'],
    ['0.000', '0.00%'],
    ['-5.125', '-5.13%'],
    ['-0.001', '-0.00%'],
    ['1500.000', '1500.00%']
  ])('Should show %s as %s', (value, expected) => {
    expect(formatPercent(value)).toBe(expected)
  })
})

describe('#formatDecimal', () => {
  test.each([
    ['1234.5', 3, '1,234.500'],
    ['0.0005', 3, '0.001'],
    ['-1', 3, '-1.000'],
    ['-1234.5', 3, '-1,234.500'],
    ['1.25', 1, '1.3']
  ])('Should show %s to %i places as %s', (value, places, expected) => {
    expect(formatDecimal(value, places)).toBe(expected)
  })
})
