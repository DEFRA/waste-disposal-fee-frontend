import { formatNumericDateTime } from './format-numeric-date-time.js'

describe('#formatNumericDateTime', () => {
  test.each([
    ['in winter, in UTC', '2026-01-09T09:05:00Z', '09.01.2026 at 09:05'],
    ['in summer, an hour ahead', '2026-07-01T09:05:00Z', '01.07.2026 at 10:05'],
    [
      'after midnight in London only',
      '2026-06-30T23:30:00Z',
      '01.07.2026 at 00:30'
    ],
    [
      'just before the clocks go forward',
      '2026-03-29T00:59:00Z',
      '29.03.2026 at 00:59'
    ],
    [
      'just after the clocks go forward',
      '2026-03-29T01:00:00Z',
      '29.03.2026 at 02:00'
    ],
    [
      'in the afternoon, in 24-hour time',
      '2026-11-28T15:38:00Z',
      '28.11.2026 at 15:38'
    ]
  ])('Should show a time %s', (_case, time, expected) => {
    expect(formatNumericDateTime(new Date(time))).toBe(expected)
  })
})
