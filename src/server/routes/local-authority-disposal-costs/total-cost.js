/**
 * Reads a total cost as the .NET frontend did, with decimal.TryParse,
 * NumberStyles.Currency and the en-GB culture, so both frontends accept the
 * same values and read them as the same number. Its tests pin that against
 * the .NET frontend's results.
 */

const largestMantissa = 2n ** 96n - 1n
const largestWholeDigits = 29
const largestScale = 28

// White space as .NET's parser sees it, written for a regex
const space = '[\\t\\n\\v\\f\\r ]'
// Before the number, at most one sign or "(" and one "£". White space may
// come first, and after a sign only once there's been a "£".
const beforePattern = `${space}*(?:[-+(]£${space}*|£${space}*(?:[-+(]${space}*)?|[-+(])?`
// The number, with commas between the first digit and the point
const numberPattern = String.raw`\d[\d,]*(?:\.\d*)?|\.\d+`
// After the number, signs, ")", "£" and white space in any order; scan()
// counts them
const afterPattern = `[-+)£\\t\\n\\v\\f\\r ]*`
const currencyText = new RegExp(
  `^(${beforePattern})(${numberPattern})(${afterPattern})\\0*$`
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
 * .NET keeps as many digits as fit a 96-bit value with at most 28 decimal
 * places, then rounds what's left half to even.
 * @returns { mantissa, scale }, or undefined when the value is too big
 */
function fitDecimal({ digits, pointAt }) {
  if (digits === '') {
    return {
      mantissa: 0n,
      scale: Math.min(Math.max(-pointAt, 0), largestScale)
    }
  }

  if (pointAt > largestWholeDigits) {
    return undefined
  }

  let mantissa = 0n
  let used = 0

  // Every whole digit, then decimal places up to the largest scale
  const canTakeDigit = () =>
    used < pointAt || (used < digits.length && used - pointAt < largestScale)
  const nextDigit = () => BigInt(digits[used])

  while (canTakeDigit() && mantissa * 10n + nextDigit() <= largestMantissa) {
    mantissa = mantissa * 10n + nextDigit()
    used++
  }
  let scale = used - pointAt

  const rest = digits.slice(used)
  const isOverHalf =
    rest[0] > '5' || (rest[0] === '5' && /[1-9]/.test(rest.slice(1)))
  const isHalf = rest[0] === '5' && !isOverHalf
  if (isOverHalf || (isHalf && mantissa % 2n === 1n)) {
    mantissa++
    if (mantissa > largestMantissa) {
      mantissa = (mantissa + 9n) / 10n
      scale--
    }
  }

  if (scale < 0) {
    return undefined
  }

  return scale > largestScale
    ? { mantissa: 0n, scale: largestScale }
    : { mantissa, scale }
}

/**
 * Writes the value as .NET writes a decimal: every decimal place it has,
 * and no minus sign on zero.
 */
function format({ isNegative, mantissa, scale }) {
  const digits = mantissa.toString().padStart(scale + 1, '0')
  const whole = digits.slice(0, digits.length - scale)
  const fraction = digits.slice(digits.length - scale)
  const sign = isNegative && mantissa !== 0n ? '-' : ''

  return `${sign}${whole}${fraction ? `.${fraction}` : ''}`
}

/**
 * @returns the total cost as a decimal number in text, such as "-1000.50",
 * or undefined if .NET wouldn't read it
 */
export function readTotalCost(text) {
  const scanned = scan(text)
  const fitted = scanned && fitDecimal(scanned)
  return fitted && format({ isNegative: scanned.isNegative, ...fitted })
}
