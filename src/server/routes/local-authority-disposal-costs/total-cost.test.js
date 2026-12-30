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

describe('#readTotalCost', () => {
  test.each(dotnetResults)(
    'Should read %j as the .NET frontend does',
    (text, expected) => {
      expect(readTotalCost(text)).toBe(expected ?? undefined)
    }
  )
})
