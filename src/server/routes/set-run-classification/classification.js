import { runDetailsStates } from '#/server/routes/calculation-run-details/state.js'

// The API's order, which the options follow
const classificationOrder = ['None', 'Test', 'Initial', 'Recalculation']

/**
 * @returns the classification's name on the pages
 */
export function classificationLabel(classification) {
  return classification === 'None' ? 'Unclassified' : classification
}

/**
 * @param run the API's run, with runClassification
 * @param classifications the classifications the API says the run can have
 * @returns the classifications to offer for the run, in the API's order:
 * those the API allows and Unclassified, apart from the run's own
 */
export function classificationOptions(run, classifications) {
  const options = new Set(run.runClassification === 'None' ? [] : ['None'])

  for (const classification of classifications) {
    if (classification !== run.runClassification) {
      options.add(classification)
    }
  }

  return [...options].sort(
    (a, b) => classificationOrder.indexOf(a) - classificationOrder.indexOf(b)
  )
}

export const importantNotices = {
  none: 'None',
  testOnlyIncompleted: 'TestOnlyIncompleted',
  testOnlyOutdated: 'TestOnlyOutdated',
  alreadyCompleted: 'AlreadyCompleted'
}

function latest(runs, timeOf) {
  return runs.reduce(
    (found, run) => (!found || timeOf(run) > timeOf(found) ? run : found),
    null
  )
}

/**
 * The Important notice on the classify page, about the year's official runs:
 * Initial and Recalculation runs, which are complete once their billing file
 * is shared.
 * @param classifications the classifications the API says the run can have
 * @param classifiedRuns the year's classified runs, with updatedAt and
 * billingFile.sharedAt as Dates
 * @returns { notice, incompleteOfficialRunId, initialRunCompletedAt,
 * recalculationCompletedAt }, with the last three null when there's none
 */
export function importantNotice(classifications, classifiedRuns) {
  const officialRuns = classifiedRuns.filter((run) =>
    ['Initial', 'Recalculation'].includes(run.runClassification)
  )
  const completedRuns = officialRuns.filter((run) => run.billingFile?.isShared)
  const incompleteRuns = officialRuns.filter(
    (run) => !completedRuns.includes(run)
  )

  const latestShared = (classification) =>
    latest(
      completedRuns.filter((run) => run.runClassification === classification),
      (run) => run.billingFile.sharedAt
    )?.billingFile.sharedAt ?? null

  const details = {
    incompleteOfficialRunId:
      latest(incompleteRuns, (run) => run.updatedAt)?.runId ?? null,
    initialRunCompletedAt: latestShared('Initial'),
    recalculationCompletedAt: latestShared('Recalculation')
  }

  if (classifications.length === 1 && classifications[0] === 'Test') {
    return {
      notice:
        details.incompleteOfficialRunId === null
          ? importantNotices.testOnlyOutdated
          : importantNotices.testOnlyIncompleted,
      ...details
    }
  }

  if (details.initialRunCompletedAt || details.recalculationCompletedAt) {
    return { notice: importantNotices.alreadyCompleted, ...details }
  }

  return { notice: importantNotices.none, ...details }
}

export const billingResets = {
  none: 'None',
  billingDecisions: 'BillingDecisions',
  draftBillingFile: 'DraftBillingFile'
}

const decisionsResetStates = new Set([
  runDetailsStates.acceptOrRejectInProgress,
  runDetailsStates.acceptOrRejectNothingToBill,
  runDetailsStates.acceptOrRejectAllNoAction,
  runDetailsStates.acceptOrRejectNothingToBillAfterDraft,
  runDetailsStates.generateBillingFile,
  runDetailsStates.generateBillingFileDraftOutOfDate,
  runDetailsStates.billingFileGenerationFailed
])

/**
 * What changing an official run's classification undoes, for the confirm
 * page to warn about. The API applies the same rule when it makes the change.
 * @param run the API's run, with runClassification
 * @param state the run's state on the run details page, or null
 */
export function billingReset(run, state) {
  if (!['Initial', 'Recalculation'].includes(run.runClassification)) {
    return billingResets.none
  }

  if (state === runDetailsStates.shareBillingFile) {
    return billingResets.draftBillingFile
  }

  return decisionsResetStates.has(state)
    ? billingResets.billingDecisions
    : billingResets.none
}
