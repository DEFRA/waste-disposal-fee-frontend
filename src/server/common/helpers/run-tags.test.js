import { classificationTag, hasStatus, statusTag } from './run-tags.js'

describe('#runTags', () => {
  test.each([
    ['Initial', { text: 'Initial', classes: 'govuk-tag--purple' }],
    [
      'Recalculation',
      { text: 'Recalculation', classes: 'govuk-tag--turquoise' }
    ],
    ['Test', { text: 'Test', classes: 'govuk-tag--grey' }],
    ['None', { text: 'Unclassified', classes: '' }],
    ['Unknown', { text: 'Unclassified', classes: '' }],
    [undefined, { text: 'Unclassified', classes: '' }]
  ])('Should tag classification %s', (classification, expected) => {
    expect(classificationTag(classification)).toEqual(expected)
  })

  test.each([
    ['CalculationRunning', 'Calculation running', 'govuk-tag--blue'],
    ['CalculationFailed', 'Calculation failed', 'govuk-tag--red'],
    ['AwaitingClassification', 'Awaiting classification', 'govuk-tag--yellow'],
    ['TestRunCompleted', 'Test run completed', 'govuk-tag--green'],
    [
      'AcceptOrRejectBillingInstructions',
      'Accept or reject billing instructions',
      'govuk-tag--yellow'
    ],
    ['GenerateBillingFile', 'Generate billing file', 'govuk-tag--yellow'],
    [
      'BillingFileGenerationFailed',
      'Generate billing file',
      'govuk-tag--yellow'
    ],
    ['BillingFileGenerating', 'Billing file generating', 'govuk-tag--blue'],
    ['ShareBillingFile', 'Share billing file', 'govuk-tag--yellow'],
    ['Completed', 'Completed', 'govuk-tag--green']
  ])('Should tag status %s as "%s"', (status, text, classes) => {
    expect(statusTag(status)).toEqual({ text, classes })
  })

  test.each(['Unknown', 'SomethingNew', undefined])(
    'Should show no status tag for %s',
    (status) => {
      expect(statusTag(status)).toBeNull()
    }
  )

  test.each([
    ['Completed', true],
    ['CalculationRunning', true],
    ['Unknown', false],
    ['SomethingNew', false],
    [undefined, false]
  ])('Should say whether status %s is known', (runStatus, expected) => {
    expect(hasStatus(runStatus)).toBe(expected)
  })
})
