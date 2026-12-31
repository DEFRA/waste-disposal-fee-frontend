import {
  canChangeClassification,
  getRunDetailsState,
  needsBillingDecisions,
  runDetailsStates
} from './state.js'

const acceptOrRejectRun = { runStatus: 'AcceptOrRejectBillingInstructions' }
const oldDraft = { isLatest: false }

function decisions({ pending = 0, accepted = 0, rejected = 0, noAction = 0 }) {
  return { pending, accepted, rejected, noAction }
}

// The cases are those of the .NET frontend's RunDetailsPageStateHelperTests
describe('#getRunDetailsState', () => {
  test.each([
    ['CalculationRunning', runDetailsStates.calculationRunning],
    ['CalculationFailed', runDetailsStates.calculationFailed],
    ['AwaitingClassification', runDetailsStates.awaitingClassification],
    ['TestRunCompleted', runDetailsStates.testRunCompleted],
    ['BillingFileGenerating', runDetailsStates.billingFileGenerating],
    [
      'BillingFileGenerationFailed',
      runDetailsStates.billingFileGenerationFailed
    ],
    ['ShareBillingFile', runDetailsStates.shareBillingFile],
    ['Completed', runDetailsStates.completed]
  ])('Should follow the run status %s', (runStatus, expected) => {
    expect(getRunDetailsState({ runStatus })).toBe(expected)
  })

  test('Should be GenerateBillingFile when the run has no draft', () => {
    expect(
      getRunDetailsState({
        runStatus: 'GenerateBillingFile',
        billingFile: null
      })
    ).toBe(runDetailsStates.generateBillingFile)
  })

  test('Should be GenerateBillingFileDraftOutOfDate when the run has a draft', () => {
    expect(
      getRunDetailsState({
        runStatus: 'GenerateBillingFile',
        billingFile: oldDraft
      })
    ).toBe(runDetailsStates.generateBillingFileDraftOutOfDate)
  })

  test.each(['Unknown', 'SomethingNew', undefined])(
    'Should be null for the status %s',
    (runStatus) => {
      expect(getRunDetailsState({ runStatus })).toBeNull()
    }
  )

  test('Should be null when billing decisions are needed but missing', () => {
    expect(getRunDetailsState(acceptOrRejectRun)).toBeNull()
  })

  test('Should be ready to review when every decision is pending', () => {
    expect(
      getRunDetailsState(acceptOrRejectRun, decisions({ pending: 5 }))
    ).toBe(runDetailsStates.acceptOrRejectReadyToReview)
  })

  test('Should be ready to review when the run has no producers', () => {
    expect(getRunDetailsState(acceptOrRejectRun, decisions({}))).toBe(
      runDetailsStates.acceptOrRejectReadyToReview
    )
  })

  test.each([
    ['some accepted', { accepted: 1 }],
    ['some rejected', { rejected: 1 }]
  ])('Should be in progress with %s', (_, counts) => {
    expect(
      getRunDetailsState(
        acceptOrRejectRun,
        decisions({ pending: 5, ...counts })
      )
    ).toBe(runDetailsStates.acceptOrRejectInProgress)
  })

  test('Should be in progress when an old draft exists', () => {
    expect(
      getRunDetailsState(
        { ...acceptOrRejectRun, billingFile: oldDraft },
        decisions({ pending: 1, accepted: 1 })
      )
    ).toBe(runDetailsStates.acceptOrRejectInProgress)
  })

  test.each([
    ['all rejected', 0],
    ['rejected and No action', 4]
  ])('Should be nothing to bill when %s', (_, noAction) => {
    expect(
      getRunDetailsState(
        acceptOrRejectRun,
        decisions({ rejected: 3, noAction })
      )
    ).toBe(runDetailsStates.acceptOrRejectNothingToBill)
  })

  test('Should be all No action when nothing is pending, accepted or rejected', () => {
    expect(
      getRunDetailsState(acceptOrRejectRun, decisions({ noAction: 4 }))
    ).toBe(runDetailsStates.acceptOrRejectAllNoAction)
  })

  test('Should be nothing to bill after a draft when the run has a draft', () => {
    expect(
      getRunDetailsState(
        { ...acceptOrRejectRun, billingFile: oldDraft },
        decisions({ rejected: 3 })
      )
    ).toBe(runDetailsStates.acceptOrRejectNothingToBillAfterDraft)
  })
})

describe('#needsBillingDecisions', () => {
  test.each([
    ['AcceptOrRejectBillingInstructions', true],
    ['GenerateBillingFile', false],
    ['Completed', false]
  ])('Should say whether %s needs billing decisions', (runStatus, expected) => {
    expect(needsBillingDecisions({ runStatus })).toBe(expected)
  })
})

describe('#canChangeClassification', () => {
  test.each([
    ['CalculationRunning', false],
    ['CalculationFailed', false],
    ['AwaitingClassification', true],
    ['TestRunCompleted', true],
    ['AcceptOrRejectBillingInstructions', true],
    ['GenerateBillingFile', true],
    ['BillingFileGenerating', false],
    ['BillingFileGenerationFailed', true],
    ['ShareBillingFile', true],
    ['Completed', false]
  ])(
    'Should say whether %s can change classification',
    (runStatus, expected) => {
      expect(canChangeClassification(runStatus)).toBe(expected)
    }
  )
})
