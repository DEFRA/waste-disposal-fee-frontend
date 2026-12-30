import { readDecimal } from '#/server/common/helpers/decimal.js'
import {
  financialYear,
  selectedRelativeYear
} from '#/server/common/helpers/relative-year.js'

/**
 * Checks a cost is a number before the page shows it, so one that isn't gives
 * the error page rather than breaking the page as it renders (a template
 * renders after hapi's error handling).
 * @returns the cost as decimal text, for the money filter
 */
function totalCostText({ totalCost }) {
  const text = String(totalCost)
  readDecimal(text)
  return text
}

/**
 * @returns a section for each nation, in the order each first comes, with
 * its costs in the order the API gives them
 */
export function nationSections(costs) {
  const nations = Map.groupBy(costs, ({ country }) => country)

  return [...nations].map(([name, nationCosts]) => ({
    name,
    rows: nationCosts.map((cost) => ({
      id: cost.lapcapTempUniqueRef,
      material: cost.material,
      totalCost: totalCostText(cost)
    }))
  }))
}

/**
 * The year's local authority disposal costs, or that there are none. The API
 * answering with an error status shows as none, as on .NET.
 */
export async function viewLocalAuthorityDisposalCostsPage({
  accessToken,
  now,
  calculatorApi,
  relativeYearStartingMonth,
  sessionRelativeYear
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })
  const costs =
    (await calculatorApi.getLocalAuthorityDisposalCosts(
      accessToken,
      relativeYear
    )) ?? []
  const [firstCost] = costs

  return {
    viewModel: {
      pageTitle: 'Local authority disposal costs',
      financialYear: financialYear(relativeYear),
      isSet: costs.length > 0,
      lastUpdatedBy: firstCost?.createdBy,
      lastUpdatedAt: firstCost?.createdAt,
      nations: nationSections(costs)
    }
  }
}
