import { paths } from '#/server/common/constants/paths.js'
import {
  classificationTag,
  statusTag
} from '#/server/common/helpers/run-tags.js'
import { financialYear } from '#/server/common/helpers/relative-year.js'
import {
  billingResets,
  classificationLabel
} from '#/server/routes/set-run-classification/classification.js'
import {
  canChangeClassification,
  getRunDetailsState,
  needsBillingDecisions,
  runDetailsStates as states
} from './state.js'

const shareWithFss = 'Share with the Financial Services Supplier (FSS)'
const changeThisClassification = 'Change this classification'
const acceptOrRejectAndGenerate =
  'Accept or reject the billing instructions and generate a draft billing file'
const classifyFirst = 'Classify this calculation first.'
const classifyAndGenerateFirst =
  'Classify the run and generate a draft billing file before sharing.'

function tile(text, { href, hint, hintBold = false, textBold = false } = {}) {
  return { text, href, hint, hintBold, textBold }
}

/**
 * @returns the numbered action tiles for the state, or none
 */
function actionTiles(state, runId) {
  const classify = paths.setRunClassification(runId)
  const billingInstructions = paths.billingInstructions(runId)

  switch (state) {
    case states.calculationRunning:
      return [
        tile('Classify this calculation', {
          hint: 'You can do this once the calculation has finished.',
          textBold: true
        }),
        tile(acceptOrRejectAndGenerate, { hint: classifyFirst }),
        tile(shareWithFss, { hint: classifyAndGenerateFirst })
      ]
    case states.awaitingClassification:
      return [
        tile('Classify this calculation', { href: classify }),
        tile(acceptOrRejectAndGenerate, { hint: classifyFirst }),
        tile(shareWithFss, { hint: classifyAndGenerateFirst })
      ]
    case states.testRunCompleted:
      return [
        tile(changeThisClassification, {
          href: classify,
          hint: "Change this run's classification."
        }),
        tile('Billing instructions', {
          hint: 'Test runs cannot have billing instructions.',
          hintBold: true
        }),
        tile(shareWithFss, {
          hint: 'Test runs cannot have a billing file to share.',
          hintBold: true
        })
      ]
    case states.acceptOrRejectReadyToReview:
    case states.acceptOrRejectInProgress:
    case states.generateBillingFile:
      return [
        tile(changeThisClassification, { href: classify }),
        tile(acceptOrRejectAndGenerate, { href: billingInstructions }),
        tile(shareWithFss, {
          hint: 'Generate a draft billing file before sharing it.',
          hintBold: true
        })
      ]
    case states.shareBillingFile:
      return [
        tile(changeThisClassification, { href: classify }),
        tile(
          'Amend the billing instructions and regenerate the draft billing file',
          { href: billingInstructions }
        ),
        tile(shareWithFss, { href: paths.sendBillingFile(runId) })
      ]
    case states.billingFileGenerationFailed:
      return [
        tile(changeThisClassification, { href: classify }),
        tile('Generate a draft billing file', {
          hint: 'Use Retry to try generating the file again.'
        }),
        tile(shareWithFss, {
          hint: 'This can only be done once the billing file is ready.',
          hintBold: true
        })
      ]
    case states.completed:
      return [
        tile(
          'The classification cannot be changed once the billing file is shared.'
        ),
        tile(
          'Billing instructions cannot be changed once the billing file is shared.'
        ),
        tile('Shared with the Financial Services Supplier (FSS).')
      ]
    default:
      return []
  }
}

const classificationWarnings = {
  [states.shareBillingFile]:
    'If you change the classification after a draft billing file exists, you will have to redo the billing instructions and regenerate the billing file.',
  [states.generateBillingFileDraftOutOfDate]:
    'If you change the classification, your accept or reject decisions will be cleared and the draft billing file will no longer be valid. You will need to review the billing instructions and generate a new draft billing file.',
  [states.billingFileGenerationFailed]:
    'If you change the classification, your accept or reject decisions will be cleared. You will need to review the billing instructions again before generating a draft billing file.'
}

const nothingToBill = {
  title: 'You do not need to generate a draft billing file',
  text: 'No billing instructions have been accepted for this run, so there is nothing to bill. This means nothing needs to be shared with the Financial Services Supplier (FSS).'
}

const stateBanners = {
  [states.billingFileGenerating]: {
    title: 'Your draft billing file is still generating',
    text: 'This can take up to 15 minutes. Refresh the page to check whether it is ready.'
  },
  [states.generateBillingFileDraftOutOfDate]: {
    title: 'The draft billing file is out of date',
    text: 'Billing instructions have changed since this draft was generated. Regenerate the draft billing file before downloading or sharing it.'
  },
  [states.acceptOrRejectNothingToBill]: nothingToBill,
  [states.acceptOrRejectAllNoAction]: nothingToBill,
  [states.acceptOrRejectNothingToBillAfterDraft]: {
    title: 'You do not need to generate a draft billing file',
    text: 'The billing instructions have changed and none are now accepted, so there is nothing to bill or send to the Financial Services Supplier (FSS). You can amend the billing instructions if needed.'
  }
}

/**
 * The Important banner: that the classification has just changed, and what
 * that reset, or else what the state needs the user to know
 */
function importantBanner(run, state, changedReset) {
  if (changedReset) {
    const now = `This calculation is now ${classificationLabel(run.runClassification)}.`
    const text = {
      [billingResets.draftBillingFile]: `${now} Your billing decisions have been reset and the draft billing file has been deleted. The calculation and its results file have been kept.`,
      [billingResets.billingDecisions]: `${now} Your billing decisions have been reset. The calculation and its results file have been kept.`
    }[changedReset]

    return {
      title: 'The classification has been changed',
      text: text ?? now
    }
  }

  return stateBanners[state] ?? null
}

const savedDecisions =
  'Your billing decisions have been saved. Review them when you are ready to generate the draft billing file.'

const intros = {
  [states.calculationRunning]:
    'This calculation is still running. Refresh this page to check whether it has finished.',
  [states.awaitingClassification]:
    'Classify this calculation before reviewing the billing instructions and generating a draft billing file.',
  [states.testRunCompleted]:
    'Download the results file to review it. Test runs cannot be used to generate or share a billing file.',
  [states.acceptOrRejectReadyToReview]:
    'Accept or reject each billing instruction before you generate the draft billing file.',
  [states.acceptOrRejectInProgress]: savedDecisions,
  [states.generateBillingFile]: savedDecisions,
  [states.billingFileGenerating]:
    'Refresh this page to check whether the draft billing file is ready.',
  [states.shareBillingFile]:
    'Review the draft billing file and share it with the Financial Services Supplier (FSS).',
  [states.generateBillingFileDraftOutOfDate]:
    'Regenerate the draft billing file before downloading or sharing it.',
  [states.billingFileGenerationFailed]:
    'Try generating the draft billing file again.',
  [states.acceptOrRejectNothingToBillAfterDraft]:
    'You can amend the billing instructions or change the classification.',
  [states.calculationFailed]: null,
  [states.acceptOrRejectNothingToBill]: null,
  [states.acceptOrRejectAllNoAction]: null,
  [states.completed]:
    'This billing file has been shared with the Financial Services Supplier (FSS). You can download the files, but you cannot change this run.'
}

const draftBillingFileStates = new Set([
  states.shareBillingFile,
  states.generateBillingFileDraftOutOfDate,
  states.billingFileGenerating,
  states.billingFileGenerationFailed,
  states.acceptOrRejectNothingToBillAfterDraft
])

function billingFileLabel(run, state) {
  if (state === states.completed) {
    return 'Billing file'
  }

  if (
    draftBillingFileStates.has(state) ||
    (state === states.acceptOrRejectInProgress && run.billingFile)
  ) {
    return 'Draft billing file'
  }

  return null
}

/**
 * The downloads table's rows, each with a link or, with no href,
 * Unavailable; or null when the calculation failed and there's no file
 */
function downloads(run, state) {
  if (state === states.calculationFailed) {
    return null
  }

  const rows = [
    {
      label: 'Results file',
      linkText: 'Download results file',
      href:
        state === states.calculationRunning
          ? null
          : paths.downloadResultFile(run.runId)
    }
  ]

  const label = billingFileLabel(run, state)
  if (label) {
    rows.push({
      label,
      linkText: 'Download billing file',
      href: [states.completed, states.shareBillingFile].includes(state)
        ? paths.downloadBillingFile(run.runId)
        : null
    })
  }

  return rows
}

const nextSteps = {
  [states.calculationFailed]: {
    heading: 'Next step',
    paragraphs: [
      'You can delete this run if you have completed another successful calculation.'
    ]
  },
  [states.generateBillingFileDraftOutOfDate]: {
    heading: 'Generate new draft billing file',
    paragraphs: ['The new draft will use your saved billing decisions.']
  },
  [states.acceptOrRejectNothingToBill]: {
    heading: 'Next step',
    paragraphs: [
      'All actionable billing instructions have been rejected. You can amend your decisions, change the classification using Change above, or delete this calculation.'
    ]
  },
  [states.acceptOrRejectAllNoAction]: {
    heading: 'Next step',
    paragraphs: [
      'All billing instructions are No action. There are no decisions to accept or reject. Continue to view the billing instructions.',
      'You can change the classification using Change above, or delete this calculation.'
    ]
  },
  [states.acceptOrRejectNothingToBillAfterDraft]: {
    heading: 'Review billing instructions',
    paragraphs: [
      'The previous draft is unavailable because your billing decisions have changed. A new draft can only be generated when all actionable instructions have a decision and at least one is accepted. Continue is unavailable while there is nothing to share.'
    ]
  }
}

function primaryButton(state, runId) {
  switch (state) {
    case states.generateBillingFileDraftOutOfDate:
      return {
        text: 'Generate new draft billing file',
        href: paths.checkBillingDecisionsFromRunDetails(runId)
      }
    case states.acceptOrRejectNothingToBill:
    case states.acceptOrRejectNothingToBillAfterDraft:
      return {
        text: 'Amend billing instructions',
        href: paths.billingInstructions(runId)
      }
    case states.acceptOrRejectAllNoAction:
      return {
        text: 'View billing instructions',
        href: paths.billingInstructions(runId)
      }
    default:
      return null
  }
}

/**
 * The delete button: the main button for a failed calculation, a secondary
 * one while the classification can change, otherwise none
 */
function deleteButton(run, state) {
  if (state === states.calculationFailed) {
    return { classes: '' }
  }

  return canChangeClassification(run.runStatus)
    ? { classes: 'govuk-button--secondary' }
    : null
}

/**
 * The Classification tag on this page, where unclassified runs are blue
 */
function detailsClassificationTag(runClassification) {
  const tag = classificationTag(runClassification)
  return tag.text === 'Unclassified'
    ? { ...tag, classes: 'govuk-tag--blue' }
    : tag
}

/**
 * @param classificationChanged the change just made on the classify pages,
 * { runId, to, reset }, kept in the session
 * @returns what to show for the run, and whether the change it shows can be
 * forgotten; or a page to redirect to: the error page for a run the API
 * doesn't give, the dashboard for one this page can't show
 */
export async function runDetailsPage({
  runId,
  accessToken,
  calculatorApi,
  classificationChanged
}) {
  const run = await calculatorApi.getCalculatorRun(accessToken, runId)
  if (!run) {
    return { redirect: paths.standardError }
  }

  const forgetChange = classificationChanged?.runId === run.runId
  const decisions = needsBillingDecisions(run)
    ? await calculatorApi.getBillingDecisions(accessToken, run.runId)
    : undefined
  const state = getRunDetailsState(run, decisions)

  if (!state) {
    return { redirect: paths.home, forgetChange }
  }

  const changedReset =
    forgetChange && classificationChanged.to === run.runClassification
      ? classificationChanged.reset
      : null
  const tiles = actionTiles(state, run.runId)
  const changeable = canChangeClassification(run.runStatus)

  return {
    forgetChange,
    viewModel: {
      pageTitle: run.runName,
      run,
      state,
      breadcrumbs: [
        { text: 'Manage waste disposal fee calculations', href: paths.home },
        { text: run.runName }
      ],
      generationFailed: state === states.billingFileGenerationFailed,
      calculationFailed: state === states.calculationFailed,
      deleteHref: paths.calculationRunDelete(run.runId),
      banner: importantBanner(run, state, changedReset),
      intro: intros[state] ?? null,
      statusTag: statusTag(run.runStatus),
      classificationTag: detailsClassificationTag(run.runClassification),
      changeClassificationHref: changeable
        ? paths.setRunClassification(run.runId)
        : null,
      financialYear: financialYear(run.relativeYear),
      shared:
        state === states.completed && run.billingFile
          ? { at: run.billingFile.sharedAt, by: run.billingFile.sharedBy }
          : null,
      downloads: downloads(run, state),
      noDraftNeeded: [
        states.acceptOrRejectNothingToBill,
        states.acceptOrRejectAllNoAction
      ].includes(state),
      classificationWarning: classificationWarnings[state] ?? null,
      tiles,
      nextStep: nextSteps[state] ?? null,
      retryAction: paths.retryDraftBillingFile(run.runId),
      primaryButton: primaryButton(state, run.runId),
      deleteButton: deleteButton(run, state),
      refreshHref:
        state === states.billingFileGenerating
          ? paths.calculationRunDetails(run.runId)
          : null
    }
  }
}
