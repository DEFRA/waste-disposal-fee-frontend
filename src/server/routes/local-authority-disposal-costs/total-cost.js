/**
 * Reads a total cost as the .NET frontend did, with decimal.TryParse,
 * NumberStyles.Currency and the en-GB culture, so both frontends accept the
 * same values and read them as the same number. Its tests pin that against
 * the .NET frontend's results.
 */

const whiteSpace = new Set(['\t', '\n', '\v', '\f', '\r', ' '])
const currencySymbol = '£'
const largestMantissa = 2n ** 96n - 1n
const largestWholeDigits = 29
const largestScale = 28

function isSign(char) {
  return char === '+' || char === '-'
}

function isDigit(char) {
  return char >= '0' && char <= '9'
}

/**
 * Before the number: a sign or an opening bracket, the pound sign, and white
 * space before any sign, or after a sign once there's a pound sign.
 */
function readBeforeNumber(reading) {
  for (; reading.index < reading.text.length; reading.index++) {
    const char = reading.text[reading.index]
    const canSkipWhiteSpace = !reading.hasSign || reading.hasCurrency

    if (whiteSpace.has(char) && canSkipWhiteSpace) {
      continue
    }

    if (!reading.hasSign && isSign(char)) {
      reading.hasSign = true
      reading.isNegative = char === '-'
    } else if (!reading.hasSign && char === '(') {
      reading.hasSign = true
      reading.isBracketOpen = true
      reading.isNegative = true
    } else if (!reading.hasCurrency && char === currencySymbol) {
      reading.hasCurrency = true
    } else {
      return
    }
  }
}

/**
 * The number: digits, one decimal point, and commas after the first digit
 * and before the point. Leading zeros aren't kept, but one straight after
 * the point still moves it.
 */
function readDigits(reading) {
  for (; reading.index < reading.text.length; reading.index++) {
    const char = reading.text[reading.index]
    const isBeforePoint = reading.pointAt === undefined
    const isThousandsComma = char === ',' && reading.hasDigits && isBeforePoint

    if (isDigit(char)) {
      reading.hasDigits = true
      if (reading.digits !== '' || char !== '0') {
        reading.digits += char
      } else if (!isBeforePoint) {
        reading.pointAt--
      }
    } else if (char === '.' && isBeforePoint) {
      reading.pointAt = reading.digits.length
    } else if (!isThousandsComma) {
      return
    }
  }
}

/**
 * After the number: white space, a sign if there's been none, the closing
 * bracket, and the pound sign if there's been none.
 */
function readAfterNumber(reading) {
  for (; reading.index < reading.text.length; reading.index++) {
    const char = reading.text[reading.index]

    if (whiteSpace.has(char)) {
      continue
    }

    if (!reading.hasSign && isSign(char)) {
      reading.hasSign = true
      reading.isNegative = char === '-'
    } else if (reading.isBracketOpen && char === ')') {
      reading.isBracketOpen = false
    } else if (!reading.hasCurrency && char === currencySymbol) {
      reading.hasCurrency = true
    } else {
      return
    }
  }
}

/**
 * .NET ignores NUL characters at the end of the text, and nothing else.
 */
function isOnlyNullsLeft({ text, index }) {
  return [...text.slice(index)].every((char) => char === '\0')
}

/**
 * @returns { isNegative, digits, pointAt }: the significant digits as
 * written and where the decimal point falls among them. Undefined if the text
 * isn't a number in .NET's currency style.
 */
function scan(text) {
  const reading = {
    text,
    index: 0,
    hasSign: false,
    isBracketOpen: false,
    hasCurrency: false,
    isNegative: false,
    hasDigits: false,
    digits: '',
    pointAt: undefined
  }

  readBeforeNumber(reading)
  readDigits(reading)
  if (!reading.hasDigits) {
    return undefined
  }

  readAfterNumber(reading)
  if (reading.isBracketOpen || !isOnlyNullsLeft(reading)) {
    return undefined
  }

  const { isNegative, digits, pointAt } = reading
  return { isNegative, digits, pointAt: pointAt ?? digits.length }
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
