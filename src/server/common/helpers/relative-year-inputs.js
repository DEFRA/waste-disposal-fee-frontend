import { config } from '#/config/config.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'

/**
 * @returns what page logic needs to work out the selected relative year: the
 * year kept in the session, the current time and the year's starting month
 */
export function relativeYearInputs(request, clock) {
  return {
    sessionRelativeYear: request.yar.get(sessionKeys.relativeYear),
    now: clock(),
    relativeYearStartingMonth: config.get('relativeYearStartingMonth')
  }
}
