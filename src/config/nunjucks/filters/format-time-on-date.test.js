import { formatTimeOnDate } from './format-time-on-date.js'

describe('#formatTimeOnDate', () => {
  test.each([
    ['in winter, in UTC', '2026-11-26T16:18:00Z', '16:18 on 26 November 2026'],
    [
      'in summer, an hour ahead',
      '2026-07-01T09:05:00Z',
      '10:05 on 1 July 2026'
    ],
    [
      'after midnight in London only',
      '2026-06-30T23:30:00Z',
      '00:30 on 1 July 2026'
    ],
    [
      'just before the clocks go back',
      '2026-10-25T00:59:00Z',
      '01:59 on 25 October 2026'
    ],
    [
      'just after the clocks go back',
      '2026-10-25T01:00:00Z',
      '01:00 on 25 October 2026'
    ]
  ])('Should show a time %s', (_case, time, expected) => {
    expect(formatTimeOnDate(new Date(time))).toBe(expected)
  })
})
