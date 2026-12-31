import { paths } from '#/server/common/constants/paths.js'
import { financialYear } from '#/server/common/helpers/relative-year.js'
import { classificationLabel } from '#/server/routes/set-run-classification/classification.js'
import { parseFormRunId } from '#/server/routes/calculation-run-details/run-id.js'

/**
 * @returns the warning about what deleting the run loses
 */
export function deleteWarning(run) {
  if (!['Initial', 'Recalculation'].includes(run.runClassification)) {
    return 'You cannot undo this deletion.'
  }

  return run.billingFile
    ? 'You cannot undo this deletion. Any billing decisions or draft billing file for this calculation will be lost.'
    : 'You cannot undo this deletion. Any billing decisions for this calculation will be lost.'
}

function summaryRows(rows) {
  return rows.map(([key, value, classes]) => ({
    key: { text: key },
    value: { text: value, classes }
  }))
}

function runRows(run) {
  return [
    ['Run name', run.runName, 'govuk-!-text-break-word'],
    ['Calculation ID', String(run.runId)],
    ['Financial year', financialYear(run.relativeYear)]
  ]
}

/**
 * @returns the delete page's view model, or the dashboard to redirect to
 * when the API gives no run
 */
export async function deletePage({ runId, accessToken, calculatorApi }) {
  const run = await calculatorApi.getCalculatorRun(accessToken, runId)
  if (!run) {
    return { redirect: paths.home }
  }

  return {
    viewModel: {
      pageTitle: 'Are you sure you want to delete this calculation?',
      runId: run.runId,
      summary: summaryRows([
        ...runRows(run),
        ['Classification', classificationLabel(run.runClassification)]
      ]),
      warning: deleteWarning(run),
      detailsHref: paths.calculationRunDetails(run.runId)
    }
  }
}

/**
 * Deletes the run. A failure, with its cause, is for the caller to log.
 * @returns the deleted page's view model, or the error page to redirect to,
 * with { runId, error } when the API failed
 */
export async function deleteRun({ form, accessToken, calculatorApi }) {
  const runId = parseFormRunId(form?.RunId)
  if (runId === null) {
    return { redirect: paths.standardError }
  }

  try {
    const run = await calculatorApi.getCalculatorRun(accessToken, runId)
    if (!run) {
      return { redirect: paths.standardError }
    }

    await calculatorApi.deleteCalculatorRun(accessToken, runId)

    return {
      viewModel: {
        pageTitle: 'Calculation deleted',
        summary: summaryRows(runRows(run))
      }
    }
  } catch (error) {
    return { redirect: paths.standardError, failure: { runId, error } }
  }
}
