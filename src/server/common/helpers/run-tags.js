const classificationTags = {
  Initial: { text: 'Initial', classes: 'govuk-tag--purple' },
  Recalculation: { text: 'Recalculation', classes: 'govuk-tag--turquoise' },
  Test: { text: 'Test', classes: 'govuk-tag--grey' }
}

const unclassifiedTag = { text: 'Unclassified', classes: '' }

const statusTags = {
  CalculationRunning: {
    text: 'Calculation running',
    classes: 'govuk-tag--blue'
  },
  CalculationFailed: { text: 'Calculation failed', classes: 'govuk-tag--red' },
  AwaitingClassification: {
    text: 'Awaiting classification',
    classes: 'govuk-tag--yellow'
  },
  TestRunCompleted: { text: 'Test run completed', classes: 'govuk-tag--green' },
  AcceptOrRejectBillingInstructions: {
    text: 'Accept or reject billing instructions',
    classes: 'govuk-tag--yellow'
  },
  GenerateBillingFile: {
    text: 'Generate billing file',
    classes: 'govuk-tag--yellow'
  },
  BillingFileGenerationFailed: {
    text: 'Generate billing file',
    classes: 'govuk-tag--yellow'
  },
  BillingFileGenerating: {
    text: 'Billing file generating',
    classes: 'govuk-tag--blue'
  },
  ShareBillingFile: {
    text: 'Share billing file',
    classes: 'govuk-tag--yellow'
  },
  Completed: { text: 'Completed', classes: 'govuk-tag--green' }
}

/**
 * @returns the Classification tag for a run's classification. Anything other
 * than Initial, Recalculation or Test shows as Unclassified.
 */
export function classificationTag(runClassification) {
  return classificationTags[runClassification] ?? unclassifiedTag
}

/**
 * @returns whether the API's run status is one the service knows. A run with
 * an Unknown status has no tag and no link to its details.
 */
export function hasStatus(runStatus) {
  return Object.hasOwn(statusTags, runStatus ?? '')
}

/**
 * @returns the Status tag for the API's run status, or null for Unknown, which
 * shows no tag
 */
export function statusTag(runStatus) {
  return statusTags[runStatus] ?? null
}
