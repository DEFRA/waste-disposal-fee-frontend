import { readFileSync } from 'node:fs'

import { readTotalCost } from './total-cost.js'

/**
 * What the .NET frontend's LapcapCsvMapper read each total cost as (null
 * when it refused it): chosen edge cases, such as
 * "(1,000.50)", "1.50", "-0.00", exponents, other currencies and numbers too
 * long or too big for a .NET decimal, then random text made of digits, signs,
 * brackets, "£", commas, points and spaces
 */
const dotnetResults = JSON.parse(
  readFileSync(
    new URL('./test-files/total-cost-dotnet-results.json', import.meta.url),
    'utf8'
  )
)

/**
 * .NET rounds a value whose digits don't fit its decimal type, at most 28
 * decimal places and 96 bits, but Node sends the digits as written and the
 * Calculator API rounds them
 */
function hasMoreDigitsThanADecimal(text) {
  const [whole, fraction = ''] = text.replace(/[^\d.]/g, '').split('.')
  return fraction.length > 28 || BigInt(whole + fraction || '0') >= 2n ** 96n
}

const roundedByDotnet = dotnetResults.filter(
  ([text, expected]) => expected !== null && hasMoreDigitsThanADecimal(text)
)
const readExactly = dotnetResults.filter(
  (result) => !roundedByDotnet.includes(result)
)

describe('#readTotalCost', () => {
  test.each(readExactly)(
    'Should read %j as the .NET frontend does',
    (text, expected) => {
      expect(readTotalCost(text)).toBe(expected ?? undefined)
    }
  )

  test.each(roundedByDotnet)(
    'Should read %j as the same amount as the .NET frontend, to the 3 decimal places the API keeps',
    (text, expected) => {
      expect(Number(readTotalCost(text)).toFixed(3)).toBe(
        Number(expected).toFixed(3)
      )
    }
  )
})
