import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { calculatorRun } from '#/test-helpers/calculator-runs.js'
import { linkByText, parseHtml, textOf, textsOf } from '#/test-helpers/html.js'

const draft = { isLatest: true, isShared: false, sharedAt: null }
const sharedFile = {
  isLatest: true,
  isShared: true,
  sharedAt: new Date('2026-08-02T13:30:00Z'),
  sharedBy: 'Sam Sharer'
}

function decisions({ pending = 0, accepted = 0, rejected = 0, noAction = 0 }) {
  return { pending, accepted, rejected, noAction }
}

/**
 * A run in each state the page shows, with the billing decisions that give
 * the state when the run is accepting or rejecting billing instructions
 */
const runsByState = {
  CalculationRunning: {
    run: { runStatus: 'CalculationRunning', runClassification: 'None' }
  },
  CalculationFailed: {
    run: { runStatus: 'CalculationFailed', runClassification: 'None' }
  },
  AwaitingClassification: {
    run: { runStatus: 'AwaitingClassification', runClassification: 'None' }
  },
  TestRunCompleted: {
    run: { runStatus: 'TestRunCompleted', runClassification: 'Test' }
  },
  AcceptOrRejectReadyToReview: {
    run: { runStatus: 'AcceptOrRejectBillingInstructions' },
    decisions: decisions({ pending: 5 })
  },
  AcceptOrRejectInProgress: {
    run: { runStatus: 'AcceptOrRejectBillingInstructions' },
    decisions: decisions({ pending: 4, accepted: 1 })
  },
  AcceptOrRejectNothingToBill: {
    run: { runStatus: 'AcceptOrRejectBillingInstructions' },
    decisions: decisions({ rejected: 3 })
  },
  AcceptOrRejectAllNoAction: {
    run: { runStatus: 'AcceptOrRejectBillingInstructions' },
    decisions: decisions({ noAction: 4 })
  },
  AcceptOrRejectNothingToBillAfterDraft: {
    run: {
      runStatus: 'AcceptOrRejectBillingInstructions',
      billingFile: { ...draft, isLatest: false }
    },
    decisions: decisions({ rejected: 3 })
  },
  GenerateBillingFile: { run: { runStatus: 'GenerateBillingFile' } },
  GenerateBillingFileDraftOutOfDate: {
    run: {
      runStatus: 'GenerateBillingFile',
      billingFile: { ...draft, isLatest: false }
    }
  },
  BillingFileGenerating: { run: { runStatus: 'BillingFileGenerating' } },
  BillingFileGenerationFailed: {
    run: { runStatus: 'BillingFileGenerationFailed' }
  },
  ShareBillingFile: {
    run: { runStatus: 'ShareBillingFile', billingFile: draft }
  },
  Completed: { run: { runStatus: 'Completed', billingFile: sharedFile } }
}

const shareWithFss = 'Share with the Financial Services Supplier (FSS)'
const acceptOrRejectAndGenerate =
  'Accept or reject the billing instructions and generate a draft billing file'

describe('#calculationRunDetails', () => {
  const calculatorApi = stubCalculatorApi()
  let accessToken
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({
      calculatorApi,
      clock: () => new Date('2026-10-01T12:00:00Z')
    })
    server.route({
      method: 'POST',
      path: '/test/classification-changed',
      handler(request, h) {
        request.yar.set(sessionKeys.classificationChanged, request.payload)
        return h.response().code(204)
      },
      options: { plugins: { crumb: false } }
    })
    await server.initialize()
  })

  beforeEach(async () => {
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    calculatorApi.getCalculatorRun.mockReset()
    calculatorApi.getBillingDecisions.mockReset()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function givenRun(state, fields = {}) {
    const { run, decisions: runDecisions } = runsByState[state]
    const apiRun = calculatorRun({
      runId: 12,
      runName: 'June run',
      relativeYear: 2026,
      billingFile: null,
      ...run,
      ...fields
    })
    calculatorApi.getCalculatorRun.mockResolvedValue(apiRun)
    calculatorApi.getBillingDecisions.mockResolvedValue(runDecisions)
    return apiRun
  }

  async function getPage(url = '/CalculationRunDetails/12') {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
    return { ...response, document: parseHtml(response.result) }
  }

  async function setClassificationChanged(change) {
    const response = await server.inject({
      method: 'POST',
      url: '/test/classification-changed',
      headers: { cookie },
      payload: change
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
  }

  function detailsRows(document) {
    return [
      ...document.querySelectorAll(
        '.app-summary-list--wide-values .govuk-summary-list__row'
      )
    ].map((row) => [
      textOf(row.querySelector('.govuk-summary-list__key')),
      textOf(row.querySelector('.govuk-summary-list__value'))
    ])
  }

  function downloadRows(document) {
    return [
      ...document.querySelectorAll(
        'h2 + dl.govuk-summary-list:not(.app-summary-list--wide-values) .govuk-summary-list__row'
      )
    ].map((row) => {
      const link = row.querySelector('a')
      return [
        textOf(row.querySelector('dt')),
        link ? link.getAttribute('href') : textOf(row.querySelector('dd'))
      ]
    })
  }

  function tiles(document) {
    return [...document.querySelectorAll('.app-tile-group .tile')].map(
      (tile) => {
        const [number, text, hint] = tile.querySelectorAll('p')
        const link = text.querySelector('a')
        return {
          number: textOf(number),
          text: textOf(text),
          href: link?.getAttribute('href'),
          hint: hint ? textOf(hint) : undefined
        }
      }
    )
  }

  function bannerText(document) {
    const banner = document.querySelector('.govuk-notification-banner')
    return (
      banner && {
        title: textOf(banner.querySelector('#govuk-notification-banner-title')),
        heading: textOf(
          banner.querySelector('.govuk-notification-banner__heading')
        ),
        text: textOf(banner.querySelector('.govuk-body'))
      }
    )
  }

  function buttons(document) {
    return [...document.querySelectorAll('.govuk-button-group > *')].map(
      (element) => [
        textOf(element),
        element.getAttribute('href') ?? element.getAttribute('form')
      ]
    )
  }

  function intro(document) {
    const next = document.querySelector('h1').nextElementSibling
    return next.tagName === 'P' ? textOf(next) : null
  }

  test("Should show the run's details", async () => {
    givenRun('AwaitingClassification', {
      createdAt: new Date('2026-07-01T08:05:00Z'),
      createdBy: 'Jo Bloggs'
    })

    const { statusCode, document } = await getPage()

    expect(calculatorApi.getCalculatorRun).toHaveBeenCalledWith(accessToken, 12)
    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe('June run - Calculate waste disposal fees')
    expect(textOf(document.querySelector('h1'))).toBe('June run')
    expect(detailsRows(document)).toEqual([
      ['Run name', 'June run'],
      ['Calculation ID', '12'],
      ['Status', 'Awaiting classification'],
      ['Classification', 'Unclassified'],
      ['Financial year', '2026 to 2027'],
      ['Calculation date and time', '1 July 2026 at 09:05'],
      ['Run by', 'Jo Bloggs']
    ])
    expect(
      document.querySelector(
        '.govuk-summary-list__value strong.govuk-tag--yellow'
      ).classList
    ).toContain('app-tag--no-max-width')
  })

  test('Should link back to the dashboard with breadcrumbs', async () => {
    givenRun('AwaitingClassification')

    const { document } = await getPage()

    const breadcrumbs = document.querySelector('.govuk-breadcrumbs')
    expect(textsOf(breadcrumbs.querySelectorAll('li'))).toEqual([
      'Manage waste disposal fee calculations',
      'June run'
    ])
    expect(
      linkByText(
        breadcrumbs,
        'Manage waste disposal fee calculations'
      ).getAttribute('href')
    ).toBe('/')
    expect(linkByText(document, 'Back to dashboard').getAttribute('href')).toBe(
      '/'
    )
  })

  test.each([
    ['None', 'Unclassified', 'govuk-tag--blue'],
    ['Test', 'Test', 'govuk-tag--grey'],
    ['Initial', 'Initial', 'govuk-tag--purple'],
    ['Recalculation', 'Recalculation', 'govuk-tag--turquoise']
  ])(
    'Should tag the classification %s',
    async (runClassification, text, classes) => {
      givenRun('GenerateBillingFile', { runClassification })

      const { document } = await getPage()

      const row = [
        ...document.querySelectorAll('.govuk-summary-list__row')
      ].find(
        (element) => textOf(element.querySelector('dt')) === 'Classification'
      )
      const tag = row.querySelector('strong.govuk-tag')
      expect(textOf(tag)).toBe(text)
      expect(tag.classList).toContain(classes)
    }
  )

  test.each([
    ['AwaitingClassification', true],
    ['TestRunCompleted', true],
    ['ShareBillingFile', true],
    ['CalculationRunning', false],
    ['CalculationFailed', false],
    ['BillingFileGenerating', false],
    ['Completed', false]
  ])(
    'In %s, should link to change the classification: %s',
    async (state, changeable) => {
      givenRun(state)

      const { document } = await getPage()

      const change = document.querySelector('.govuk-summary-list__actions a')
      if (changeable) {
        expect(textOf(change)).toBe('Change classification')
        expect(change.getAttribute('href')).toBe('/SetRunClassification/12')
      } else {
        expect(change).toBeNull()
      }
    }
  )

  test('Should show when the billing file was shared, and by whom, once completed', async () => {
    givenRun('Completed')

    const { document } = await getPage()

    expect(detailsRows(document).slice(-2)).toEqual([
      ['Billing file shared', '2 August 2026 at 14:30'],
      ['Shared by', 'Sam Sharer']
    ])
  })

  test.each(Object.keys(runsByState).filter((state) => state !== 'Completed'))(
    'Should not show when the billing file was shared in %s',
    async (state) => {
      givenRun(state)

      const { document } = await getPage()

      expect(detailsRows(document).map(([key]) => key)).not.toContain(
        'Shared by'
      )
    }
  )

  // The content of each state, from the .NET frontend's view
  test.each([
    [
      'CalculationRunning',
      {
        intro:
          'This calculation is still running. Refresh this page to check whether it has finished.',
        downloads: [['Results file', 'Unavailable']],
        tiles: [
          {
            number: '1',
            text: 'Classify this calculation',
            href: undefined,
            hint: 'You can do this once the calculation has finished.'
          },
          {
            number: '2',
            text: acceptOrRejectAndGenerate,
            href: undefined,
            hint: 'Classify this calculation first.'
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Classify the run and generate a draft billing file before sharing.'
          }
        ],
        buttons: [['Back to dashboard', '/']]
      }
    ],
    [
      'CalculationFailed',
      {
        intro: null,
        downloads: [],
        tiles: [],
        nextStep: [
          'Next step',
          'You can delete this run if you have completed another successful calculation.'
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AwaitingClassification',
      {
        intro:
          'Classify this calculation before reviewing the billing instructions and generating a draft billing file.',
        downloads: [['Results file', '/DownloadResultFile/12']],
        tiles: [
          {
            number: '1',
            text: 'Classify this calculation',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: acceptOrRejectAndGenerate,
            href: undefined,
            hint: 'Classify this calculation first.'
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Classify the run and generate a draft billing file before sharing.'
          }
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'TestRunCompleted',
      {
        intro:
          'Download the results file to review it. Test runs cannot be used to generate or share a billing file.',
        downloads: [['Results file', '/DownloadResultFile/12']],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: "Change this run's classification."
          },
          {
            number: '2',
            text: 'Billing instructions',
            href: undefined,
            hint: 'Test runs cannot have billing instructions.'
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Test runs cannot have a billing file to share.'
          }
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AcceptOrRejectReadyToReview',
      {
        intro:
          'Accept or reject each billing instruction before you generate the draft billing file.',
        downloads: [['Results file', '/DownloadResultFile/12']],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: acceptOrRejectAndGenerate,
            href: '/BillingInstructions/12',
            hint: undefined
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Generate a draft billing file before sharing it.'
          }
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AcceptOrRejectInProgress',
      {
        intro:
          'Your billing decisions have been saved. Review them when you are ready to generate the draft billing file.',
        downloads: [['Results file', '/DownloadResultFile/12']],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: acceptOrRejectAndGenerate,
            href: '/BillingInstructions/12',
            hint: undefined
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Generate a draft billing file before sharing it.'
          }
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AcceptOrRejectNothingToBill',
      {
        banner: 'You do not need to generate a draft billing file',
        intro: null,
        downloads: [['Results file', '/DownloadResultFile/12']],
        noDraftNeeded: true,
        tiles: [],
        nextStep: [
          'Next step',
          'All actionable billing instructions have been rejected. You can amend your decisions, change the classification using Change above, or delete this calculation.'
        ],
        buttons: [
          ['Amend billing instructions', '/BillingInstructions/12'],
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AcceptOrRejectAllNoAction',
      {
        banner: 'You do not need to generate a draft billing file',
        intro: null,
        downloads: [['Results file', '/DownloadResultFile/12']],
        noDraftNeeded: true,
        tiles: [],
        nextStep: [
          'Next step',
          'All billing instructions are No action. There are no decisions to accept or reject. Continue to view the billing instructions.',
          'You can change the classification using Change above, or delete this calculation.'
        ],
        buttons: [
          ['View billing instructions', '/BillingInstructions/12'],
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'AcceptOrRejectNothingToBillAfterDraft',
      {
        banner: 'You do not need to generate a draft billing file',
        intro:
          'You can amend the billing instructions or change the classification.',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Draft billing file', 'Unavailable']
        ],
        tiles: [],
        nextStep: [
          'Review billing instructions',
          'The previous draft is unavailable because your billing decisions have changed. A new draft can only be generated when all actionable instructions have a decision and at least one is accepted. Continue is unavailable while there is nothing to share.'
        ],
        buttons: [
          ['Amend billing instructions', '/BillingInstructions/12'],
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'GenerateBillingFile',
      {
        intro:
          'Your billing decisions have been saved. Review them when you are ready to generate the draft billing file.',
        downloads: [['Results file', '/DownloadResultFile/12']],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: acceptOrRejectAndGenerate,
            href: '/BillingInstructions/12',
            hint: undefined
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'Generate a draft billing file before sharing it.'
          }
        ],
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'GenerateBillingFileDraftOutOfDate',
      {
        banner: 'The draft billing file is out of date',
        intro:
          'Regenerate the draft billing file before downloading or sharing it.',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Draft billing file', 'Unavailable']
        ],
        tiles: [],
        warning:
          'If you change the classification, your accept or reject decisions will be cleared and the draft billing file will no longer be valid. You will need to review the billing instructions and generate a new draft billing file.',
        nextStep: [
          'Generate new draft billing file',
          'The new draft will use your saved billing decisions.'
        ],
        buttons: [
          [
            'Generate new draft billing file',
            '/CheckBillingDecisions/12?fromCalculationDetails=True'
          ],
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'BillingFileGenerating',
      {
        banner: 'Your draft billing file is still generating',
        intro:
          'Refresh this page to check whether the draft billing file is ready.',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Draft billing file', 'Unavailable']
        ],
        tiles: [],
        buttons: [
          ['Refresh the page', '/CalculationRunDetails/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'BillingFileGenerationFailed',
      {
        intro: 'Try generating the draft billing file again.',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Draft billing file', 'Unavailable']
        ],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: 'Generate a draft billing file',
            href: undefined,
            hint: 'Use Retry to try generating the file again.'
          },
          {
            number: '3',
            text: shareWithFss,
            href: undefined,
            hint: 'This can only be done once the billing file is ready.'
          }
        ],
        warning:
          'If you change the classification, your accept or reject decisions will be cleared. You will need to review the billing instructions again before generating a draft billing file.',
        buttons: [
          ['Retry', 'retry-form'],
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'ShareBillingFile',
      {
        intro:
          'Review the draft billing file and share it with the Financial Services Supplier (FSS).',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Draft billing file', '/DownloadBillingFile/12']
        ],
        tiles: [
          {
            number: '1',
            text: 'Change this classification',
            href: '/SetRunClassification/12',
            hint: undefined
          },
          {
            number: '2',
            text: 'Amend the billing instructions and regenerate the draft billing file',
            href: '/BillingInstructions/12',
            hint: undefined
          },
          {
            number: '3',
            text: shareWithFss,
            href: '/SendBillingFile/12',
            hint: undefined
          }
        ],
        warning:
          'If you change the classification after a draft billing file exists, you will have to redo the billing instructions and regenerate the billing file.',
        buttons: [
          ['Delete calculation', '/CalculationRunDelete/12'],
          ['Back to dashboard', '/']
        ]
      }
    ],
    [
      'Completed',
      {
        intro:
          'This billing file has been shared with the Financial Services Supplier (FSS). You can download the files, but you cannot change this run.',
        downloads: [
          ['Results file', '/DownloadResultFile/12'],
          ['Billing file', '/DownloadBillingFile/12']
        ],
        tiles: [
          {
            number: '1',
            text: 'The classification cannot be changed once the billing file is shared.',
            href: undefined,
            hint: undefined
          },
          {
            number: '2',
            text: 'Billing instructions cannot be changed once the billing file is shared.',
            href: undefined,
            hint: undefined
          },
          {
            number: '3',
            text: 'Shared with the Financial Services Supplier (FSS).',
            href: undefined,
            hint: undefined
          }
        ],
        buttons: [['Back to dashboard', '/']]
      }
    ]
  ])('Should show the %s state', async (state, expected) => {
    givenRun(state)

    const { statusCode, document } = await getPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(intro(document)).toBe(expected.intro)
    expect(bannerText(document)?.heading ?? null).toBe(expected.banner ?? null)
    expect(downloadRows(document)).toEqual(expected.downloads)
    if (state === 'CalculationFailed') {
      expect(textsOf(document.querySelectorAll('p.govuk-body'))).toContain(
        'No results file was generated.'
      )
    }
    expect(
      textsOf(document.querySelectorAll('p.govuk-body')).includes(
        'No draft billing file is required.'
      )
    ).toBe(expected.noDraftNeeded ?? false)
    expect(tiles(document)).toEqual(expected.tiles)
    expect(headingTexts(document).includes('Actions')).toBe(
      expected.tiles.length > 0
    )
    expect(
      textOf(document.querySelector('.govuk-warning-text__text')) || null
    ).toBe(expected.warning ? `Warning ${expected.warning}` : null)
    expect(nextStep(document)).toEqual(expected.nextStep ?? null)
    expect(buttons(document)).toEqual(expected.buttons)
  })

  function headingTexts(document) {
    return textsOf(document.querySelectorAll('h2'))
  }

  function nextStep(document) {
    const heading = [...document.querySelectorAll('h2.govuk-heading-l')].find(
      (element) =>
        [
          'Next step',
          'Generate new draft billing file',
          'Review billing instructions'
        ].includes(textOf(element))
    )
    if (!heading) {
      return null
    }
    return [
      textOf(heading),
      ...textsOf(heading.parentElement.querySelectorAll('p.govuk-body'))
    ]
  }

  test('Should bold the right tile text and hints', async () => {
    givenRun('CalculationRunning')

    const { document } = await getPage()

    const [first, , third] = document.querySelectorAll('.app-tile-group .tile')
    expect(first.querySelectorAll('p')[1].classList).toContain(
      'govuk-!-font-weight-bold'
    )
    expect(third.querySelectorAll('p')[2].classList).not.toContain(
      'govuk-!-font-weight-bold'
    )
  })

  test('Should say the calculation failed, linking to delete it', async () => {
    givenRun('CalculationFailed')

    const { document } = await getPage()

    const summary = document.querySelector('.govuk-error-summary')
    expect(textOf(summary.querySelector('h2'))).toBe(
      'The calculation has failed'
    )
    expect(
      linkByText(summary, 'Please delete this calculation').getAttribute('href')
    ).toBe('/CalculationRunDelete/12')
    const deleteButton = linkByText(
      document.querySelector('.govuk-button-group'),
      'Delete calculation'
    )
    expect(deleteButton.classList).not.toContain('govuk-button--secondary')
  })

  test('Should make Delete calculation a secondary button while the classification can change', async () => {
    givenRun('AwaitingClassification')

    const { document } = await getPage()

    expect(linkByText(document, 'Delete calculation').classList).toContain(
      'govuk-button--secondary'
    )
  })

  test('Should offer to retry generating the billing file, posting to the .NET frontend', async () => {
    givenRun('BillingFileGenerationFailed')

    const { document } = await getPage()

    const summary = document.querySelector('.govuk-error-summary')
    expect(textOf(summary.querySelector('h2'))).toBe(
      'There was a problem generating the draft billing file'
    )
    const link = summary.querySelector('#retry-link')
    expect(link.getAttribute('href')).toBe('#retry')
    expect(link.dataset.form).toBe('retry-form')
    const form = document.querySelector('#retry-form')
    expect(form.getAttribute('method')).toBe('post')
    expect(form.getAttribute('action')).toBe('/RetryDraftBillingFile/12')
    const button = document.querySelector('#retry')
    expect(button.getAttribute('type')).toBe('submit')
    expect(button.getAttribute('form')).toBe('retry-form')
    expect(
      [...document.querySelectorAll('script')].some((script) =>
        script.getAttribute('src')?.includes('submit-form-link')
      )
    ).toBe(true)
  })

  test('Should only load the Retry script when it is needed', async () => {
    givenRun('ShareBillingFile')

    const { document } = await getPage()

    expect(
      [...document.querySelectorAll('script')].some((script) =>
        script.getAttribute('src')?.includes('submit-form-link')
      )
    ).toBe(false)
  })

  test.each([
    [
      'AcceptOrRejectInProgress',
      { billingFile: { ...draft, isLatest: false } },
      [
        ['Results file', '/DownloadResultFile/12'],
        ['Draft billing file', 'Unavailable']
      ]
    ],
    [
      'AcceptOrRejectInProgress',
      {},
      [['Results file', '/DownloadResultFile/12']]
    ]
  ])(
    'In %s, should list the draft billing file only when there is one',
    async (state, fields, expected) => {
      givenRun(state, fields)

      const { document } = await getPage()

      expect(downloadRows(document)).toEqual(expected)
    }
  )

  test('Should only ask the API for billing decisions while they are being made', async () => {
    givenRun('ShareBillingFile')
    await getPage()
    expect(calculatorApi.getBillingDecisions).not.toHaveBeenCalled()

    givenRun('AcceptOrRejectInProgress')
    await getPage()
    expect(calculatorApi.getBillingDecisions).toHaveBeenCalledWith(
      accessToken,
      12
    )
  })

  describe('After the classification is changed', () => {
    test.each([
      [
        'DraftBillingFile',
        'This calculation is now Test. Your billing decisions have been reset and the draft billing file has been deleted. The calculation and its results file have been kept.'
      ],
      [
        'BillingDecisions',
        'This calculation is now Test. Your billing decisions have been reset. The calculation and its results file have been kept.'
      ],
      ['None', 'This calculation is now Test.']
    ])(
      'Should say it changed, and what the %s reset did',
      async (reset, text) => {
        givenRun('TestRunCompleted')
        await setClassificationChanged({ runId: 12, to: 'Test', reset })

        const { document } = await getPage()

        expect(bannerText(document)).toEqual({
          title: 'Important',
          heading: 'The classification has been changed',
          text
        })
      }
    )

    test('Should say Unclassified for a run changed to unclassified', async () => {
      givenRun('AwaitingClassification')
      await setClassificationChanged({ runId: 12, to: 'None', reset: 'None' })

      const { document } = await getPage()

      expect(bannerText(document).text).toBe(
        'This calculation is now Unclassified.'
      )
    })

    test('Should say it only once', async () => {
      givenRun('TestRunCompleted')
      await setClassificationChanged({ runId: 12, to: 'Test', reset: 'None' })

      await getPage()
      const { document } = await getPage()

      expect(bannerText(document)).toBeNull()
    })

    test("Should not say it for another run, and keep it for that run's page", async () => {
      givenRun('TestRunCompleted')
      await setClassificationChanged({ runId: 99, to: 'Test', reset: 'None' })

      const first = await getPage()
      expect(bannerText(first.document)).toBeNull()

      givenRun('TestRunCompleted', { runId: 99 })
      const second = await getPage('/CalculationRunDetails/99')
      expect(bannerText(second.document)?.heading).toBe(
        'The classification has been changed'
      )
    })

    test('Should not say it when the run has since been classified differently, and forget it', async () => {
      givenRun('AwaitingClassification')
      await setClassificationChanged({ runId: 12, to: 'Test', reset: 'None' })

      await getPage()
      givenRun('TestRunCompleted')
      const { document } = await getPage()

      expect(bannerText(document)).toBeNull()
    })

    test('Should take the place of the state banner', async () => {
      givenRun('BillingFileGenerating', { runClassification: 'Initial' })
      await setClassificationChanged({
        runId: 12,
        to: 'Initial',
        reset: 'None'
      })

      const { document } = await getPage()

      expect(bannerText(document).heading).toBe(
        'The classification has been changed'
      )
    })
  })

  test('Should send the user to the standard error page when the API gives no run', async () => {
    calculatorApi.getCalculatorRun.mockResolvedValue(null)

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/StandardError')
  })

  test('Should send the user to the dashboard for a run it cannot show', async () => {
    givenRun('CalculationRunning', { runStatus: 'Unknown' })

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/')
  })

  test('Should send the user to the standard error page when the billing decisions cannot be fetched', async () => {
    givenRun('AcceptOrRejectInProgress')
    calculatorApi.getBillingDecisions.mockRejectedValue(new Error('API failed'))

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/StandardError')
  })

  test.each(['abc', '12.5', '1e3', '2147483648', ''])(
    'Should not find the page for the run ID %j',
    async (runId) => {
      const { statusCode, document } = await getPage(
        `/CalculationRunDetails/${runId}`
      )

      expect(statusCode).toBe(statusCodes.notFound)
      expect(textOf(document.querySelector('h1'))).toBe('Page not found')
      expect(calculatorApi.getCalculatorRun).not.toHaveBeenCalled()
    }
  )
})
