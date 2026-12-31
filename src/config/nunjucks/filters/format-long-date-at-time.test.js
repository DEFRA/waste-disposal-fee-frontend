import { formatLongDateAtTime } from './format-long-date-at-time.js'

describe('#formatLongDateAtTime', () => {
  test.each([
    ['2026-07-01T08:05:00Z', '1 July 2026 at 09:05'],
    ['2026-12-31T23:30:00Z', '31 December 2026 at 23:30'],
    ['2026-03-29T00:59:00Z', '29 March 2026 at 00:59'],
    ['2026-03-29T01:00:00Z', '29 March 2026 at 02:00']
  ])('Should show %s in London time as "%s"', (time, expected) => {
    expect(formatLongDateAtTime(new Date(time))).toBe(expected)
  })

  test.each([null, undefined])('Should show nothing for %s', (time) => {
    expect(formatLongDateAtTime(time)).toBe('')
  })
})
