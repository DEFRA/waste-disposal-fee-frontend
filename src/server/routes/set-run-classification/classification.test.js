import { runDetailsStates } from '#/server/routes/calculation-run-details/state.js'

import {
  billingReset,
  billingResets,
  classificationLabel,
  classificationOptions,
  importantNotice,
  importantNotices
} from './classification.js'

describe('#classificationLabel', () => {
  test.each([
    ['None', 'Unclassified'],
    ['Test', 'Test'],
    ['Initial', 'Initial'],
    ['Recalculation', 'Recalculation']
  ])('Should call %s "%s"', (classification, expected) => {
    expect(classificationLabel(classification)).toBe(expected)
  })
})

describe('#classificationOptions', () => {
  test.each([
    ['None', ['Initial', 'Test'], ['Test', 'Initial']],
    ['Test', ['Initial', 'Test'], ['None', 'Initial']],
    ['Initial', ['Test', 'Initial'], ['None', 'Test']],
    ['Initial', ['Recalculation', 'Test'], ['None', 'Test', 'Recalculation']],
    ['Test', ['Test'], ['None']],
    ['None', ['Test', 'Test', 'None'], ['Test']]
  ])(
    'Should offer a %s run, allowed %j, %j',
    (runClassification, classifications, expected) => {
      expect(
        classificationOptions({ runClassification }, classifications)
      ).toEqual(expected)
    }
  )
})

function run(runClassification, { runId = 1, updatedAt, sharedAt } = {}) {
  return {
    runId,
    runClassification,
    updatedAt: updatedAt ?? new Date('2025-01-01'),
    billingFile: sharedAt ? { isShared: true, sharedAt } : null
  }
}

const allClassifications = ['Initial', 'Recalculation', 'Test']

// The cases are those of the .NET frontend's ImportantRunClassificationHelperTests
describe('#importantNotice', () => {
  test.each(['Initial', 'Recalculation'])(
    'Should say only Test is allowed while a %s run is incomplete',
    (classification) => {
      const incomplete = run(classification, { runId: 7 })

      expect(importantNotice(['Test'], [incomplete])).toMatchObject({
        notice: importantNotices.testOnlyIncompleted,
        incompleteOfficialRunId: 7
      })
    }
  )

  test('Should say the run is out of date when only Test is allowed and no official run is incomplete', () => {
    const notice = importantNotice(
      ['Test'],
      [
        run('Test', { runId: 1 }),
        run('Initial', { runId: 2, sharedAt: new Date('2025-02-01') })
      ]
    )

    expect(notice).toMatchObject({
      notice: importantNotices.testOnlyOutdated,
      incompleteOfficialRunId: null
    })
  })

  test.each([
    ['Initial', 'initialRunCompletedAt'],
    ['Recalculation', 'recalculationCompletedAt']
  ])(
    'Should say a %s run is already completed, with when it was sent',
    (classification, field) => {
      const sharedAt = new Date('2025-02-01')

      expect(
        importantNotice(allClassifications, [run(classification, { sharedAt })])
      ).toMatchObject({
        notice: importantNotices.alreadyCompleted,
        [field]: sharedAt
      })
    }
  )

  test('Should give both completion dates when both kinds are completed', () => {
    const initialSentAt = new Date('2025-01-15')
    const recalculationSentAt = new Date('2025-04-15')

    expect(
      importantNotice(allClassifications, [
        run('Initial', { runId: 1, sharedAt: initialSentAt }),
        run('Recalculation', { runId: 2, sharedAt: recalculationSentAt })
      ])
    ).toEqual({
      notice: importantNotices.alreadyCompleted,
      incompleteOfficialRunId: null,
      initialRunCompletedAt: initialSentAt,
      recalculationCompletedAt: recalculationSentAt
    })
  })

  test('Should use the most recently sent billing file of a kind', () => {
    expect(
      importantNotice(allClassifications, [
        run('Recalculation', { runId: 1, sharedAt: new Date('2025-01-01') }),
        run('Recalculation', { runId: 2, sharedAt: new Date('2025-03-01') }),
        run('Recalculation', { runId: 3, sharedAt: new Date('2025-02-01') })
      ]).recalculationCompletedAt
    ).toEqual(new Date('2025-03-01'))
  })

  test('Should put an incomplete official run before an already completed one', () => {
    const initialSentAt = new Date('2025-01-15')

    expect(
      importantNotice(
        ['Test'],
        [
          run('Initial', {
            runId: 1,
            updatedAt: initialSentAt,
            sharedAt: initialSentAt
          }),
          run('Recalculation', { runId: 2, updatedAt: new Date('2025-06-01') })
        ]
      )
    ).toEqual({
      notice: importantNotices.testOnlyIncompleted,
      incompleteOfficialRunId: 2,
      initialRunCompletedAt: initialSentAt,
      recalculationCompletedAt: null
    })
  })

  test('Should give the most recently updated incomplete official run, whatever the order', () => {
    expect(
      importantNotice(allClassifications, [
        run('Initial', { runId: 1, updatedAt: new Date('2025-01-01') }),
        run('Recalculation', { runId: 2, updatedAt: new Date('2025-03-01') }),
        run('Initial', { runId: 3, updatedAt: new Date('2025-02-01') })
      ]).incompleteOfficialRunId
    ).toBe(2)
  })

  test('Should give no notice when there are no official runs and more than Test is allowed', () => {
    expect(importantNotice(allClassifications, [run('Test')])).toEqual({
      notice: importantNotices.none,
      incompleteOfficialRunId: null,
      initialRunCompletedAt: null,
      recalculationCompletedAt: null
    })
  })
})

// The cases are those of the .NET frontend's ClassificationChangeViewModelTests
describe('#billingReset', () => {
  test.each([
    [
      'Initial',
      runDetailsStates.shareBillingFile,
      billingResets.draftBillingFile
    ],
    [
      'Recalculation',
      runDetailsStates.shareBillingFile,
      billingResets.draftBillingFile
    ],
    [
      'Initial',
      runDetailsStates.acceptOrRejectReadyToReview,
      billingResets.none
    ],
    [
      'Recalculation',
      runDetailsStates.acceptOrRejectInProgress,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.acceptOrRejectNothingToBill,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.acceptOrRejectAllNoAction,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.acceptOrRejectNothingToBillAfterDraft,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.generateBillingFile,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.generateBillingFileDraftOutOfDate,
      billingResets.billingDecisions
    ],
    [
      'Initial',
      runDetailsStates.billingFileGenerationFailed,
      billingResets.billingDecisions
    ],
    ['Test', runDetailsStates.testRunCompleted, billingResets.none],
    ['None', runDetailsStates.awaitingClassification, billingResets.none]
  ])(
    'Should reset a %s run in %s: %s',
    (runClassification, state, expected) => {
      expect(billingReset({ runClassification }, state)).toBe(expected)
    }
  )

  test('Should reset nothing without a state', () => {
    expect(billingReset({ runClassification: 'Initial' }, null)).toBe(
      billingResets.none
    )
  })
})
