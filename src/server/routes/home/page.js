import {
  financialYear,
  selectedRelativeYear
} from '#/server/common/helpers/relative-year.js'
import {
  lastPage,
  paginationViewModel,
  parsePage,
  parsePageSize
} from '#/server/common/helpers/pagination.js'
import {
  classificationTag,
  hasStatus,
  statusTag
} from '#/server/common/helpers/run-tags.js'
import { paths } from '#/server/common/constants/paths.js'

const sorts = ['Newest', 'Oldest']

/**
 * @returns Newest or Oldest, whatever its case in the query string, or
 * Newest for anything else
 */
export function parseSort(value) {
  return (
    sorts.find((sort) => sort.toLowerCase() === value?.toLowerCase()) ??
    'Newest'
  )
}

/**
 * The home page for the financial year in the session, or the current one:
 * whether the year's default parameters and disposal costs are set, and a
 * page of its runs.
 * @returns the view model, and the financial year to keep in the session
 */
export async function homePage({
  accessToken,
  now,
  calculatorApi,
  relativeYearStartingMonth,
  sessionRelativeYear,
  query
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    relativeYearStartingMonth
  })
  const sort = parseSort(query.sort)
  const pageSize = parsePageSize(query.pageSize)

  const [hasDefaultParameters, hasLocalAuthorityDisposalCosts, runs] =
    await Promise.all([
      calculatorApi.hasDefaultParameters(accessToken, relativeYear),
      calculatorApi.hasLocalAuthorityDisposalCosts(accessToken, relativeYear),
      findRuns({
        accessToken,
        calculatorApi,
        relativeYear,
        pageNumber: parsePage(query.page),
        pageSize,
        sort
      })
    ])

  return {
    viewModel: {
      pageTitle: 'Manage waste disposal fee calculations',
      financialYear: financialYear(relativeYear),
      hasDefaultParameters,
      hasLocalAuthorityDisposalCosts,
      canRunCalculation: hasDefaultParameters && hasLocalAuthorityDisposalCosts,
      sort,
      pageSize,
      runs: runs.records.map(runRow),
      pagination: paginationViewModel({
        page: runs.pageNumber,
        pageSize,
        total: runs.totalRecords,
        pageUrl: (page, size) => homeUrl({ sort, page, pageSize: size })
      })
    },
    session: { relativeYear }
  }
}

/**
 * Asks for the last page instead when the page asked for is past the end,
 * e.g. after changing to a bigger page size.
 */
async function findRuns({
  accessToken,
  calculatorApi,
  relativeYear,
  pageNumber,
  pageSize,
  sort
}) {
  const getPage = (page) =>
    calculatorApi.getCalculatorRuns(accessToken, {
      relativeYear,
      pageNumber: page,
      pageSize,
      sort
    })
  const runs = await getPage(pageNumber)
  const last = lastPage(runs.totalRecords, pageSize)

  return pageNumber > last && last > 0 ? getPage(last) : runs
}

function runRow(run) {
  return {
    classification: classificationTag(run.runClassification),
    name: run.runName,
    href: hasStatus(run.runStatus)
      ? paths.calculationRunDetails(run.runId)
      : null,
    runId: run.runId,
    createdAt: run.createdAt,
    createdBy: run.createdBy,
    status: statusTag(run.runStatus)
  }
}

function homeUrl(query) {
  return `${paths.home}?${new URLSearchParams(query)}`
}
