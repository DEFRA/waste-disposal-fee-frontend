const wholeNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })

/**
 * @returns a whole number with thousands separators, e.g. "1,234"
 */
export function formatNumber(number) {
  return wholeNumber.format(number)
}
