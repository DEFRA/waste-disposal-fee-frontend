/**
 * Reads a total cost as the .NET frontend did, with decimal.TryParse,
 * NumberStyles.Currency and the en-GB culture, so both frontends accept the
 * same values. Its tests pin that against the .NET frontend's results. It
 * gives the digits as written: where a value has more digits than a .NET
 * decimal holds, the Calculator API rounds it as it reads the request.
 */

const largestDecimal = 2n ** 96n - 1n
const largestWholeDigits = 29

// White space as .NET's parser sees it, written for a regex
const space = String.raw`[\t\n\v\f\r ]`
// Before the number, at most one sign or "(" and one "£". White space may
// come first, and after a sign only once there's been a "£".
const beforePattern = `${space}*(?:[-+(]£${space}*|£${space}*(?:[-+(]${space}*)?|[-+(])?`
// The number, with commas between the first digit and the point
const numberPattern = String.raw`\d[\d,]*(?:\.\d*)?|\.\d+`
// After the number, signs, ")", "£" and white space in any order; scan()
// counts them
const afterPattern = String.raw`[-+)£\t\n\v\f\r ]*`
const currencyText = new RegExp(
  String.raw`^(${beforePattern})(${numberPattern})(${afterPattern})\0*$`
)

function count(text, chars) {
  return [...text].filter((char) => chars.includes(char)).length
}

/**
 * @returns { isNegative, digits, pointAt }: the significant digits as
 * written and where the decimal point falls among them. Undefined if the text
 * isn't a number in .NET's currency style.
 */
function scan(text) {
  const match = currencyText.exec(text)
  if (!match) {
    return undefined
  }
  const [, before, number, after] = match
  const all = before + after
  const isBracketed = before.includes('(')
  if (
    count(all, '+-(') > 1 ||
    count(all, '£') > 1 ||
    count(after, ')') !== (isBracketed ? 1 : 0)
  ) {
    return undefined
  }

  const [whole, fraction = ''] = number.replaceAll(',', '').split('.')
  const significantWhole = whole.replace(/^0+/, '')
  const zerosAfterPoint = significantWhole ? 0 : /^0*/.exec(fraction)[0].length
  return {
    isNegative: isBracketed || all.includes('-'),
    digits: (significantWhole + fraction).replace(/^0+/, ''),
    pointAt: significantWhole.length - zerosAfterPoint
  }
}

/**
 * .NET refuses a value too big for its decimal type, including one that
 * rounds up past the largest.
 */
function isTooBig({ digits, pointAt }) {
  if (pointAt !== largestWholeDigits) {
    return pointAt > largestWholeDigits
  }
  const whole = BigInt(digits.slice(0, pointAt))
  return (
    whole > largestDecimal ||
    (whole === largestDecimal && digits[pointAt] >= '5')
  )
}

/**
 * Writes the digits as plain decimal text, with no minus sign on zero
 */
function write({ isNegative, digits, pointAt }) {
  const zerosBefore = '0'.repeat(Math.max(-pointAt, 0))
  const zerosAfter = '0'.repeat(Math.max(pointAt - digits.length, 0))
  const padded = zerosBefore + digits + zerosAfter
  const wholeLength = Math.max(pointAt, 0)
  const whole = padded.slice(0, wholeLength) || '0'
  const fraction = padded.slice(wholeLength)
  const sign = isNegative && digits !== '' ? '-' : ''

  const point = fraction ? '.' : ''
  return `${sign}${whole}${point}${fraction}`
}

/**
 * @returns the total cost as a decimal number in text, such as "-1000.50",
 * or undefined if .NET wouldn't read it
 */
export function readTotalCost(text) {
  const scanned = scan(text)
  return scanned && !isTooBig(scanned) ? write(scanned) : undefined
}
