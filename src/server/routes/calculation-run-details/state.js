/**
 * The states of a run the calculation run details page can show. Most follow
 * the run's status; while billing instructions are being accepted or
 * rejected, the state comes from the run's billing decisions.
 */
export const runDetailsStates = {
  calculationRunning: 'CalculationRunning',
  calculationFailed: 'CalculationFailed',
  awaitingClassification: 'AwaitingClassification',
  testRunCompleted: 'TestRunCompleted',
  acceptOrRejectReadyToReview: 'AcceptOrRejectReadyToReview',
  acceptOrRejectInProgress: 'AcceptOrRejectInProgress',
  acceptOrRejectNothingToBill: 'AcceptOrRejectNothingToBill',
  acceptOrRejectAllNoAction: 'AcceptOrRejectAllNoAction',
  acceptOrRejectNothingToBillAfterDraft:
    'AcceptOrRejectNothingToBillAfterDraft',
  generateBillingFile: 'GenerateBillingFile',
  generateBillingFileDraftOutOfDate: 'GenerateBillingFileDraftOutOfDate',
  billingFileGenerating: 'BillingFileGenerating',
  billingFileGenerationFailed: 'BillingFileGenerationFailed',
  shareBillingFile: 'ShareBillingFile',
  completed: 'Completed'
}

const statesByStatus = {
  CalculationRunning: runDetailsStates.calculationRunning,
  CalculationFailed: runDetailsStates.calculationFailed,
  AwaitingClassification: runDetailsStates.awaitingClassification,
  TestRunCompleted: runDetailsStates.testRunCompleted,
  BillingFileGenerating: runDetailsStates.billingFileGenerating,
  BillingFileGenerationFailed: runDetailsStates.billingFileGenerationFailed,
  ShareBillingFile: runDetailsStates.shareBillingFile,
  Completed: runDetailsStates.completed
}

/**
 * @returns whether the run's state depends on its billing decisions, so they
 * need fetching before getRunDetailsState
 */
export function needsBillingDecisions(run) {
  return run.runStatus === 'AcceptOrRejectBillingInstructions'
}

function acceptOrRejectState(run, { accepted, rejected, noAction, pending }) {
  const organisations = accepted + rejected + noAction + pending

  if (
    (pending > 0 && accepted === 0 && rejected === 0) ||
    organisations === 0
  ) {
    return runDetailsStates.acceptOrRejectReadyToReview
  }

  if (pending > 0) {
    return runDetailsStates.acceptOrRejectInProgress
  }

  if (run.billingFile) {
    return runDetailsStates.acceptOrRejectNothingToBillAfterDraft
  }

  return rejected === 0
    ? runDetailsStates.acceptOrRejectAllNoAction
    : runDetailsStates.acceptOrRejectNothingToBill
}

/**
 * @param run the API's run, with runStatus and billingFile
 * @param decisions the run's billing decision totals { accepted, rejected,
 * noAction, pending }, only needed when needsBillingDecisions(run)
 * @returns the state the run details page shows, or null when the page
 * doesn't show the run: its status is unknown, or its decisions are needed
 * but missing
 */
export function getRunDetailsState(run, decisions) {
  if (run.runStatus === 'GenerateBillingFile') {
    return run.billingFile
      ? runDetailsStates.generateBillingFileDraftOutOfDate
      : runDetailsStates.generateBillingFile
  }

  if (needsBillingDecisions(run)) {
    return decisions ? acceptOrRejectState(run, decisions) : null
  }

  return statesByStatus[run.runStatus] ?? null
}

const fixedClassificationStatuses = new Set([
  'CalculationRunning',
  'CalculationFailed',
  'BillingFileGenerating',
  'Completed'
])

/**
 * @returns whether the run's classification can be changed in its status:
 * not while it's calculating or generating a billing file, nor once it has
 * failed or completed
 */
export function canChangeClassification(runStatus) {
  return !fixedClassificationStatuses.has(runStatus)
}
