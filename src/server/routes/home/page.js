import {
  currentRelativeYear,
  financialYear,
  selectableRelativeYears
} from '#/server/common/helpers/relative-year.js'

/**
 * The home page: the financial years with calculation runs, current year first.
 */
export async function homePage({
  accessToken,
  now,
  calculatorApi,
  relativeYearStartingMonth
}) {
  const currentYear = currentRelativeYear(now, relativeYearStartingMonth)
  const relativeYears = selectableRelativeYears(
    await calculatorApi.getRelativeYears(accessToken),
    currentYear
  )

  return {
    pageTitle: 'Home',
    heading: 'Home',
    financialYears: relativeYears.map(financialYear)
  }
}
