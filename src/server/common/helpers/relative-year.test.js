import {
  currentRelativeYear,
  financialYear,
  selectedRelativeYear
} from './relative-year.js'

describe('#relativeYear', () => {
  test.each([
    ['2026-03-31T12:00:00Z', 2025],
    ['2026-04-01T12:00:00Z', 2026],
    ['2026-12-31T12:00:00Z', 2026]
  ])('On %s the relative year is %i', (time, expected) => {
    expect(currentRelativeYear(new Date(time), 4)).toBe(expected)
  })

  // 00:30 on 1 April in London is still 31 March in UTC
  test.each([
    ['2026-03-31T23:30:00Z', 2025],
    ['2026-04-01T00:00:00Z', 2026]
  ])('Should go by the UTC date, so %s is in %i', (time, expected) => {
    vi.stubEnv('TZ', 'Europe/London')

    expect(currentRelativeYear(new Date(time), 4)).toBe(expected)

    vi.unstubAllEnvs()
  })

  test.each([
    [2025, '2025 to 2026'],
    [2099, '2099 to 2100']
  ])('%i is financial year %s', (year, expected) => {
    expect(financialYear(year)).toBe(expected)
  })

  test('Should use the year in the session when there is one', () => {
    expect(
      selectedRelativeYear({
        sessionRelativeYear: 2025,
        now: new Date('2026-10-01T12:00:00Z'),
        relativeYearStartingMonth: 4
      })
    ).toBe(2025)
  })

  test('Should use the current year when the session has none', () => {
    expect(
      selectedRelativeYear({
        sessionRelativeYear: undefined,
        now: new Date('2026-10-01T12:00:00Z'),
        relativeYearStartingMonth: 4
      })
    ).toBe(2026)
  })
})
