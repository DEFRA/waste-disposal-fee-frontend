/**
 * The relative year a time falls in. A relative year starts in
 * startingMonth (1-12), e.g. with April, 1 March 2026 is in 2025.
 * It goes by the UTC date, as the Calculator API does.
 */
export function currentRelativeYear(time, startingMonth) {
  return time.getUTCMonth() + 1 >= startingMonth
    ? time.getUTCFullYear()
    : time.getUTCFullYear() - 1
}

/**
 * @returns the financial year for a relative year, e.g. 2025 is "2025 to 2026"
 */
export function financialYear(relativeYear) {
  return `${relativeYear} to ${relativeYear + 1}`
}

/**
 * @returns the relative year the user chose, kept in the session, or the
 * current one if they haven't chosen
 */
export function selectedRelativeYear({
  sessionRelativeYear,
  now,
  relativeYearStartingMonth
}) {
  return (
    sessionRelativeYear ?? currentRelativeYear(now, relativeYearStartingMonth)
  )
}
