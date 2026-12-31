import { paths } from '#/server/common/constants/paths.js'
import { financialYear } from '#/server/common/helpers/relative-year.js'
import {
  canChangeClassification,
  getRunDetailsState,
  needsBillingDecisions
} from '#/server/routes/calculation-run-details/state.js'
import {
  billingReset,
  billingResets,
  classificationLabel,
  classificationOptions,
  importantNotice,
  importantNotices
} from './classification.js'

const notSelectedMessage = 'Select a classification'

// The API's classifications. The .NET frontend reads them in any case.
const classifications = ['Unknown', 'None', 'Test', 'Initial', 'Recalculation']

/**
 * @returns the classification named, in any case, or null
 */
export function parseClassification(value) {
  if (typeof value !== 'string') {
    return null
  }

  return (
    classifications.find(
      (classification) => classification.toLowerCase() === value.toLowerCase()
    ) ?? null
  )
}

/**
 * @returns the reset named, or None, as the .NET frontend reads a reset it
 * doesn't know
 */
function parseReset(value) {
  return Object.values(billingResets).includes(value)
    ? value
    : billingResets.none
}

/**
 * @returns the run ID from a form, or null unless it's a whole number from 1
 */
export function parseFormRunId(value) {
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value.trim())) {
    return null
  }

  const runId = Number(value.trim())
  return runId >= 1 && runId <= 2147483647 ? runId : null
}

const shortMonths = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

/**
 * @returns the date as the .NET frontend shows it on this page, e.g.
 * "02 Aug 2026". Like it, this is the date in UTC.
 */
export function formatCompletedDate(date) {
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${day} ${shortMonths[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

function runSummary(run, currentClassification = run.runClassification) {
  return [
    ['Run name', run.runName, 'govuk-!-text-break-word'],
    ['Calculation ID', String(run.runId)],
    ['Financial year', financialYear(run.relativeYear)],
    ['Current classification', classificationLabel(currentClassification)]
  ].map(([key, value, classes]) => ({
    key: { text: key },
    value: { text: value, classes }
  }))
}

/**
 * The Important banner's content, shown for unclassified and test runs
 */
function noticeContent(run, notice) {
  if (
    !['None', 'Test'].includes(run.runClassification) ||
    notice.notice === importantNotices.none
  ) {
    return null
  }

  const completed = (label, at) =>
    at && {
      label,
      text: `Already completed for financial year ${run.relativeYear} on ${formatCompletedDate(at)}`
    }

  return {
    type: notice.notice,
    incompleteOfficialRunId: notice.incompleteOfficialRunId,
    completed: [
      completed('Initial run', notice.initialRunCompletedAt),
      completed('Re-calculation run', notice.recalculationCompletedAt)
    ].filter(Boolean)
  }
}

function radioId(option, index) {
  return index === 0 ? 'ClassifyRunType' : `ClassifyRunType-${option}`
}

function classifyViewModel(run, available, hasError) {
  const heading =
    run.runClassification === 'None'
      ? 'Classify this calculation'
      : 'Change this classification'
  const detailsHref = paths.calculationRunDetails(run.runId)

  return {
    pageTitle: hasError ? `Error: ${heading}` : heading,
    heading,
    runId: run.runId,
    breadcrumbs: [{ text: run.runName, href: detailsHref }, { text: heading }],
    notice: noticeContent(
      run,
      importantNotice(available.classifications, available.classifiedRuns)
    ),
    summary: runSummary(run),
    errorMessage: hasError ? notSelectedMessage : undefined,
    options: classificationOptions(run, available.classifications).map(
      (option, index) => ({
        id: radioId(option, index),
        value: option,
        text: classificationLabel(option)
      })
    ),
    detailsHref
  }
}

async function runState(run, { accessToken, calculatorApi }) {
  const decisions = needsBillingDecisions(run)
    ? await calculatorApi.getBillingDecisions(accessToken, run.runId)
    : undefined
  return getRunDetailsState(run, decisions)
}

/**
 * @returns the classify page's view model, or a page to redirect to: the
 * error page when the API gives no run or classifications, the run's
 * details when its classification can't change
 */
export async function classifyPage({
  runId,
  accessToken,
  calculatorApi,
  hasError = false
}) {
  const run = await calculatorApi.getCalculatorRun(accessToken, runId)
  if (!run) {
    return { redirect: paths.standardError }
  }

  if (!canChangeClassification(run.runStatus)) {
    return { redirect: paths.calculationRunDetails(run.runId) }
  }

  const available = await calculatorApi.getRunClassifications(
    accessToken,
    run.runId
  )
  if (!available) {
    return { redirect: paths.standardError }
  }

  return { viewModel: classifyViewModel(run, available, hasError) }
}

function confirmUrl(runId, classification) {
  return `${paths.setRunClassification(runId)}/Confirm?${new URLSearchParams({ classification })}`
}

/**
 * The classify form: with a classification chosen, goes on to confirm it;
 * without one, shows the page again with the error
 * @returns a redirect, or the classify page's result with the error
 */
export async function submitClassification({ form, ...inputs }) {
  const runId = parseFormRunId(form?.RunId)
  if (runId === null) {
    return { redirect: paths.standardError }
  }

  const classification = parseClassification(form?.ClassifyRunType)
  if (!classification) {
    return classifyPage({ runId, hasError: true, ...inputs })
  }

  return { redirect: confirmUrl(runId, classification) }
}

/**
 * Checks the run can be changed to the classification
 * @returns null when it can, or a page to redirect to
 */
async function checkChange(run, to, { accessToken, calculatorApi }) {
  if (!canChangeClassification(run.runStatus)) {
    return paths.calculationRunDetails(run.runId)
  }

  const available = await calculatorApi.getRunClassifications(
    accessToken,
    run.runId
  )
  if (!available) {
    return paths.standardError
  }

  return to &&
    classificationOptions(run, available.classifications).includes(to)
    ? null
    : paths.setRunClassification(run.runId)
}

const resetWarnings = {
  [billingResets.draftBillingFile]:
    'Your billing decisions will be reset and the draft billing file will be deleted. You will no longer be able to download or share the draft billing file.',
  [billingResets.billingDecisions]:
    'Your billing decisions will be reset. The calculation and its results file will be kept.'
}

/**
 * @returns the confirm page's view model, or a page to redirect to
 */
export async function confirmPage({ runId, classification, ...inputs }) {
  const run = await inputs.calculatorApi.getCalculatorRun(
    inputs.accessToken,
    runId
  )
  if (!run) {
    return { redirect: paths.standardError }
  }

  const to = parseClassification(classification)
  const redirect = await checkChange(run, to, inputs)
  if (redirect) {
    return { redirect }
  }

  const reset = billingReset(run, await runState(run, inputs))
  const toLabel = classificationLabel(to)
  const heading = `Are you sure you want to change to ${toLabel}?`

  return {
    viewModel: {
      pageTitle: heading,
      heading,
      summary: runSummary(run),
      toLabel,
      warning: resetWarnings[reset] ?? null,
      formAction: `${paths.setRunClassification(run.runId)}/Confirm`,
      classification: to,
      reset,
      detailsHref: paths.calculationRunDetails(run.runId)
    }
  }
}

/**
 * Makes the change, if what it resets is still what the user was warned
 * about; if not, shows the confirm page again with the new warning
 * @returns the page to redirect to, and the change made to keep in the
 * session for the run's details page
 */
export async function confirmClassification({ runId, form, ...inputs }) {
  const run = await inputs.calculatorApi.getCalculatorRun(
    inputs.accessToken,
    runId
  )
  if (!run) {
    return { redirect: paths.standardError }
  }

  const to = parseClassification(form?.classification)
  const redirect = await checkChange(run, to, inputs)
  if (redirect) {
    return { redirect }
  }

  const reset = billingReset(run, await runState(run, inputs))
  if (reset !== parseReset(form?.reset)) {
    return { redirect: confirmUrl(run.runId, to) }
  }

  const changed = await inputs.calculatorApi.setRunClassification(
    inputs.accessToken,
    { runId: run.runId, classification: to }
  )
  if (!changed) {
    return { redirect: paths.standardError }
  }

  return {
    redirect: `${paths.setRunClassification(run.runId)}/Changed`,
    classificationChanged: { runId: run.runId, to, reset }
  }
}

/**
 * @param classificationChanged the change kept in the session, if any
 * @returns the changed page's view model, or a page to redirect to
 */
export async function changedPage({
  runId,
  accessToken,
  calculatorApi,
  classificationChanged
}) {
  const run = await calculatorApi.getCalculatorRun(accessToken, runId)
  if (!run) {
    return { redirect: paths.standardError }
  }

  const reset =
    classificationChanged?.runId === run.runId &&
    classificationChanged.to === run.runClassification
      ? classificationChanged.reset
      : billingResets.none
  const toLabel = classificationLabel(run.runClassification)
  const heading = `This calculation is now changed to ${toLabel}`

  return {
    viewModel: {
      pageTitle: heading,
      heading,
      summary: runSummary(run),
      toLabel,
      reset,
      detailsHref: paths.calculationRunDetails(run.runId)
    }
  }
}
