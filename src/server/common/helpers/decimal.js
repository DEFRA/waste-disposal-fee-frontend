const decimalPattern = /^[+-]?(?=\.?\d)\d*(\.\d*)?$/

/**
 * The Calculator API sends decimal values as strings, read here as .NET's
 * decimal.Parse reads them: optional white space, sign and thousands
 * separators.
 * @returns the value's size, as a string without sign or separators, and
 * whether it's below zero
 * @throws when the value isn't a decimal number
 */
export function readDecimal(value) {
  const decimal = String(value).trim().replaceAll(',', '')

  if (!decimalPattern.test(decimal)) {
    throw new Error(`"${value}" is not a decimal number`)
  }

  return {
    size: decimal.replace(/^[+-]/, ''),
    isNegative: decimal.startsWith('-') && /[1-9]/.test(decimal)
  }
}
