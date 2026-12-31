import { readDecimal } from '#/server/common/helpers/decimal.js'

/**
 * Formats decimal text from the API with numberFormat. The text is read as
 * .NET reads it, with white space, a sign and thousands separators, which
 * Intl.NumberFormat can't do. Intl formats the exact digits, rounding half
 * away from zero as .NET does. As on .NET, a value below zero keeps its minus
 * sign even when it rounds to zero ("-£0.00"), and a zero written with a
 * minus sign shows none ("£0.00").
 */
function formatDecimalText(numberFormat, text) {
  const { size, isNegative } = readDecimal(text)
  return `${isNegative ? '-' : ''}${numberFormat.format(size)}`
}

const pounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP'
})

const percentNumber = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false
})

const decimalFormats = new Map()

/**
 * @returns pounds and pence with thousands separators, e.g. "£2,870.00" or "-£1.00"
 */
export function formatMoney(value) {
  return formatDecimalText(pounds, value)
}

/**
 * @returns the value to 2 decimal places with a percent sign and no
 * thousands separators, e.g. "12.50%"
 */
export function formatPercent(value) {
  return `${formatDecimalText(percentNumber, value)}%`
}

/**
 * @returns the value to a fixed number of decimal places, with thousands
 * separators, e.g. "1,234.500"
 */
export function formatDecimal(value, decimalPlaces) {
  if (!decimalFormats.has(decimalPlaces)) {
    decimalFormats.set(
      decimalPlaces,
      new Intl.NumberFormat('en-GB', {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces
      })
    )
  }

  return formatDecimalText(decimalFormats.get(decimalPlaces), value)
}
