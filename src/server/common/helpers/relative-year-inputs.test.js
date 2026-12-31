import { config } from '#/config/config.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { relativeYearInputs } from './relative-year-inputs.js'

describe('#relativeYearInputs', () => {
  test("Should give the session's year, the clock's time and the starting month", () => {
    const now = new Date('2026-10-01T12:00:00Z')
    const request = {
      yar: { get: (key) => (key === sessionKeys.relativeYear ? 2025 : null) }
    }

    expect(relativeYearInputs(request, () => now)).toEqual({
      sessionRelativeYear: 2025,
      now,
      relativeYearStartingMonth: config.get('relativeYearStartingMonth')
    })
  })
})
