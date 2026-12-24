import { formatNumber } from './format-number.js'

describe('#formatNumber', () => {
  test.each([
    [0, '0'],
    [999, '999'],
    [1234, '1,234'],
    [1234567, '1,234,567']
  ])('Should show %i as %s', (number, expected) => {
    expect(formatNumber(number)).toBe(expected)
  })
})
