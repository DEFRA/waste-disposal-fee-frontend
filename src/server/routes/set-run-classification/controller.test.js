import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { calculatorRun } from '#/test-helpers/calculator-runs.js'
import { linkByText, parseHtml, textOf, textsOf } from '#/test-helpers/html.js'

describe('#setRunClassification', () => {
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
      method: 'GET',
      path: '/test/classification-changed',
      handler(request) {
        return request.yar.get(sessionKeys.classificationChanged) ?? {}
      }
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
    calculatorApi.getBillingDecisions
      .mockReset()
      .mockResolvedValue({ accepted: 1, rejected: 0, noAction: 0, pending: 2 })
    calculatorApi.getRunClassifications.mockReset()
    calculatorApi.setRunClassification.mockReset().mockResolvedValue(true)
    givenRun()
    givenClassifications(['Initial', 'Test'])
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function givenRun(fields = {}) {
    const run = calculatorRun({
      runId: 12,
      runName: 'June run',
      relativeYear: 2026,
      runClassification: 'None',
      runStatus: 'AwaitingClassification',
      billingFile: null,
      ...fields
    })
    calculatorApi.getCalculatorRun.mockResolvedValue(run)
    return run
  }

  function givenClassifications(classifications, classifiedRuns = []) {
    calculatorApi.getRunClassifications.mockResolvedValue({
      classifications,
      classifiedRuns
    })
  }

  async function get(url) {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
    return { ...response, document: parseHtml(response.result) }
  }

  async function post(url, form, crumbFrom = '/SetRunClassification/12') {
    const { document } = await get(crumbFrom)
    const crumb = document.querySelector('input[name="crumb"]').value
    const response = await server.inject({
      method: 'POST',
      url,
      headers: { cookie },
      payload: { crumb, ...form }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
    return { ...response, document: parseHtml(response.result) }
  }

  async function classificationChanged() {
    const response = await server.inject({
      method: 'GET',
      url: '/test/classification-changed',
      headers: { cookie }
    })
    return response.result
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

  function summary(document) {
    return [...document.querySelectorAll('.govuk-summary-list__row')].map(
      (row) => [
        textOf(row.querySelector('dt')),
        textOf(row.querySelector('dd'))
      ]
    )
  }

  function radios(document) {
    return [...document.querySelectorAll('input[type="radio"]')].map(
      (radio) => ({
        id: radio.id,
        name: radio.name,
        value: radio.value,
        label: textOf(document.querySelector(`label[for="${radio.id}"]`))
      })
    )
  }

  const runSummary = [
    ['Run name', 'June run'],
    ['Calculation ID', '12'],
    ['Financial year', '2026 to 2027'],
    ['Current classification', 'Unclassified']
  ]

  describe('The classify page', () => {
    test('Should offer the classifications for an unclassified run', async () => {
      const { statusCode, document } = await get('/SetRunClassification/12')

      expect(calculatorApi.getRunClassifications).toHaveBeenCalledWith(
        accessToken,
        12
      )
      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Classify this calculation - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('h1'))).toBe(
        'Classify this calculation'
      )
      expect(summary(document)).toEqual(runSummary)
      expect(radios(document)).toEqual([
        {
          id: 'ClassifyRunType',
          name: 'ClassifyRunType',
          value: 'Test',
          label: 'Test'
        },
        {
          id: 'ClassifyRunType-Initial',
          name: 'ClassifyRunType',
          value: 'Initial',
          label: 'Initial'
        }
      ])
      expect(textOf(document.querySelector('legend'))).toBe('Classification')
      expect(document.querySelector('input[name="RunId"]').value).toBe('12')
      expect(document.querySelector('form').getAttribute('action')).toBe(
        '/SetRunClassification/Submit'
      )
      expect(
        textOf(document.querySelector('.govuk-details__summary-text'))
      ).toBe('What do the classifications mean?')
      expect(
        textsOf(document.querySelectorAll('.govuk-details__text strong'))
      ).toEqual(['Unclassified', 'Test', 'Initial', 'Recalculation'])
      expect(linkByText(document, 'Cancel').getAttribute('href')).toBe(
        '/CalculationRunDetails/12'
      )
      expect(document.querySelector('.govuk-notification-banner')).toBeNull()
    })

    test('Should lead back to the run with breadcrumbs', async () => {
      const { document } = await get('/SetRunClassification/12')

      const breadcrumbs = document.querySelector('.govuk-breadcrumbs')
      expect(textsOf(breadcrumbs.querySelectorAll('li'))).toEqual([
        'June run',
        'Classify this calculation'
      ])
      expect(linkByText(breadcrumbs, 'June run').getAttribute('href')).toBe(
        '/CalculationRunDetails/12'
      )
    })

    test('Should offer to change a classified run, including to Unclassified', async () => {
      givenRun({ runClassification: 'Initial', runStatus: 'ShareBillingFile' })
      givenClassifications(['Initial', 'Test'])

      const { document } = await get('/SetRunClassification/12')

      expect(textOf(document.querySelector('h1'))).toBe(
        'Change this classification'
      )
      expect(radios(document).map(({ id, label }) => [id, label])).toEqual([
        ['ClassifyRunType', 'Unclassified'],
        ['ClassifyRunType-Test', 'Test']
      ])
    })

    test.each([
      'CalculationRunning',
      'CalculationFailed',
      'BillingFileGenerating',
      'Completed'
    ])(
      'Should send the user back to the run when its classification cannot change in %s',
      async (runStatus) => {
        givenRun({ runStatus })

        const { statusCode, headers } = await get('/SetRunClassification/12')

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/CalculationRunDetails/12')
      }
    )

    test.each([
      ['the run', 'getCalculatorRun'],
      ['the classifications', 'getRunClassifications']
    ])(
      'Should send the user to the standard error page when the API gives no %s',
      async (_, call) => {
        calculatorApi[call].mockResolvedValue(null)

        const { statusCode, headers } = await get('/SetRunClassification/12')

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/StandardError')
      }
    )

    test('Should not find the page for a run ID that is not a number', async () => {
      const { statusCode } = await get('/SetRunClassification/abc')

      expect(statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('The Important banner', () => {
    function banner(document) {
      const element = document.querySelector('.govuk-notification-banner')
      return (
        element && {
          title: textOf(
            element.querySelector('#govuk-notification-banner-title')
          ),
          content: textsOf(
            element.querySelectorAll('.govuk-notification-banner__content p')
          )
        }
      )
    }

    test('Should say only Test is allowed while an official run is incomplete', async () => {
      givenClassifications(
        ['Test'],
        [
          calculatorRun({
            runId: 7,
            runClassification: 'Initial',
            updatedAt: new Date('2026-06-01'),
            billingFile: null
          })
        ]
      )

      const { document } = await get('/SetRunClassification/12')

      expect(banner(document)).toEqual({
        title: 'Important',
        content: [
          'Run 7 is already classified, but its billing file has not yet been shared with the FSS.',
          "Until that run is completed, you may only classify this as a test run. If you want to make this an official run that can generate a billing file, you will need to either share the billing file for the run 7 with the FSS or change the run's classification to Unclassified or Test."
        ]
      })
    })

    test('Should say the run is out of date when only Test is allowed', async () => {
      givenClassifications(['Test'], [])

      const { document } = await get('/SetRunClassification/12')

      expect(banner(document).content).toEqual([
        'Test run',
        'This run is out of date, the invoice position used for this run has been superseded through the classification of other runs as designated runs in this financial year. The classification as a Test run is the only option available.'
      ])
    })

    test('Should say when each kind of official run was completed', async () => {
      givenClassifications(
        ['Recalculation', 'Test'],
        [
          calculatorRun({
            runId: 7,
            runClassification: 'Initial',
            updatedAt: new Date('2026-06-01'),
            billingFile: {
              isShared: true,
              sharedAt: new Date('2026-08-02T13:30:00Z')
            }
          }),
          calculatorRun({
            runId: 8,
            runClassification: 'Recalculation',
            updatedAt: new Date('2026-06-01'),
            billingFile: {
              isShared: true,
              sharedAt: new Date('2026-09-15T23:30:00Z')
            }
          })
        ]
      )

      const { document } = await get('/SetRunClassification/12')

      expect(banner(document).content).toEqual([
        'Initial run Already completed for financial year 2026 on 02 Aug 2026',
        'Re-calculation run Already completed for financial year 2026 on 15 Sep 2026'
      ])
    })

    test('Should not show it for an official run', async () => {
      givenRun({ runClassification: 'Initial', runStatus: 'ShareBillingFile' })
      givenClassifications(['Test'], [])

      const { document } = await get('/SetRunClassification/12')

      expect(banner(document)).toBeNull()
    })

    test('Should show it for a test run', async () => {
      givenRun({ runClassification: 'Test', runStatus: 'TestRunCompleted' })
      givenClassifications(['Test'], [])

      const { document } = await get('/SetRunClassification/12')

      expect(banner(document).content[0]).toBe('Test run')
    })
  })

  describe('Choosing a classification', () => {
    test('Should go on to confirm the choice', async () => {
      const { statusCode, headers } = await post(
        '/SetRunClassification/Submit',
        {
          RunId: '12',
          ClassifyRunType: 'Initial'
        }
      )

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(
        '/SetRunClassification/12/Confirm?classification=Initial'
      )
    })

    test('Should ask for a classification when none is chosen', async () => {
      const { statusCode, document } = await post(
        '/SetRunClassification/Submit',
        {
          RunId: '12'
        }
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Error: Classify this calculation - Calculate waste disposal fees'
      )
      const link = document.querySelector('.govuk-error-summary a')
      expect(textOf(link)).toBe('Select a classification')
      expect(link.getAttribute('href')).toBe('#ClassifyRunType')
      expect(textOf(document.querySelector('.govuk-error-message'))).toBe(
        'Error: Select a classification'
      )
    })

    test('Should ask for a classification when the one sent is not known', async () => {
      const { document } = await post('/SetRunClassification/Submit', {
        RunId: '12',
        ClassifyRunType: 'Bogus'
      })

      expect(textOf(document.querySelector('.govuk-error-summary a'))).toBe(
        'Select a classification'
      )
    })

    test.each([undefined, '', 'abc', '0', '-1'])(
      'Should send the user to the standard error page for the run ID %j',
      async (RunId) => {
        const { statusCode, headers } = await post(
          '/SetRunClassification/Submit',
          {
            ...(RunId === undefined ? {} : { RunId }),
            ClassifyRunType: 'Initial'
          }
        )

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/StandardError')
      }
    )
  })

  describe('The confirm page', () => {
    test('Should ask the user to confirm the change', async () => {
      const { statusCode, document } = await get(
        '/SetRunClassification/12/Confirm?classification=Initial'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Are you sure you want to change to Initial? - Calculate waste disposal fees'
      )
      expect(summary(document)).toEqual(runSummary)
      expect(textsOf(document.querySelectorAll('main p.govuk-body'))).toContain(
        'The calculation will be kept. Its classification will change to Initial.'
      )
      expect(document.querySelector('.govuk-warning-text')).toBeNull()
      const form = document.querySelector('form')
      expect(form.getAttribute('action')).toBe(
        '/SetRunClassification/12/Confirm'
      )
      expect(form.querySelector('input[name="classification"]').value).toBe(
        'Initial'
      )
      expect(form.querySelector('input[name="reset"]').value).toBe('None')
      expect(
        document
          .querySelector('button.govuk-button')
          .getAttribute('data-prevent-double-click')
      ).toBe('true')
      expect(linkByText(document, 'Cancel').getAttribute('href')).toBe(
        '/CalculationRunDetails/12'
      )
      expect(
        document.querySelector('.govuk-back-link').getAttribute('href')
      ).toBe('/CalculationRunDetails/12')
    })

    test('Should read the classification in any case', async () => {
      const { statusCode } = await get(
        '/SetRunClassification/12/Confirm?classification=initial'
      )

      expect(statusCode).toBe(statusCodes.ok)
    })

    test('Should call a change to unclassified Unclassified', async () => {
      givenRun({ runClassification: 'Test', runStatus: 'TestRunCompleted' })

      const { document } = await get(
        '/SetRunClassification/12/Confirm?classification=None'
      )

      expect(textOf(document.querySelector('h1'))).toBe(
        'Are you sure you want to change to Unclassified?'
      )
    })

    test.each([
      [
        'ShareBillingFile',
        undefined,
        'DraftBillingFile',
        'Your billing decisions will be reset and the draft billing file will be deleted. You will no longer be able to download or share the draft billing file.'
      ],
      [
        'AcceptOrRejectBillingInstructions',
        { accepted: 1, rejected: 0, noAction: 0, pending: 2 },
        'BillingDecisions',
        'Your billing decisions will be reset. The calculation and its results file will be kept.'
      ],
      [
        'AcceptOrRejectBillingInstructions',
        { accepted: 0, rejected: 0, noAction: 0, pending: 2 },
        'None',
        null
      ]
    ])(
      'In %s, should warn of the %s reset',
      async (runStatus, decisions, reset, warning) => {
        givenRun({ runClassification: 'Initial', runStatus })
        calculatorApi.getBillingDecisions.mockResolvedValue(decisions)

        const { document } = await get(
          '/SetRunClassification/12/Confirm?classification=Test'
        )

        expect(document.querySelector('input[name="reset"]').value).toBe(reset)
        expect(
          textOf(document.querySelector('.govuk-warning-text__text')) || null
        ).toBe(warning && `Warning ${warning}`)
      }
    )

    test.each([
      ['not offered', 'Recalculation'],
      ['the current one', 'None'],
      ['not known', 'Bogus'],
      ['missing', undefined]
    ])(
      'Should go back to choosing when the classification is %s',
      async (_, classification) => {
        const query = classification ? `?classification=${classification}` : ''

        const { statusCode, headers } = await get(
          `/SetRunClassification/12/Confirm${query}`
        )

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/SetRunClassification/12')
      }
    )

    test('Should send the user back to the run when its classification cannot change', async () => {
      givenRun({ runStatus: 'Completed' })

      const { headers } = await get(
        '/SetRunClassification/12/Confirm?classification=Test'
      )

      expect(headers.location).toBe('/CalculationRunDetails/12')
    })

    test.each(['getCalculatorRun', 'getRunClassifications'])(
      'Should send the user to the standard error page when %s gives nothing',
      async (call) => {
        calculatorApi[call].mockResolvedValue(null)

        const { headers } = await get(
          '/SetRunClassification/12/Confirm?classification=Test'
        )

        expect(headers.location).toBe('/StandardError')
      }
    )
  })

  describe('Confirming the change', () => {
    test('Should change the classification and say so', async () => {
      const { statusCode, headers } = await post(
        '/SetRunClassification/12/Confirm',
        { classification: 'Initial', reset: 'None' }
      )

      expect(calculatorApi.setRunClassification).toHaveBeenCalledWith(
        accessToken,
        {
          runId: 12,
          classification: 'Initial'
        }
      )
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/SetRunClassification/12/Changed')
      expect(await classificationChanged()).toEqual({
        runId: 12,
        to: 'Initial',
        reset: 'None'
      })
    })

    test('Should ask again when what the change resets is no longer what the user was warned about', async () => {
      givenRun({ runClassification: 'Initial', runStatus: 'ShareBillingFile' })

      const { headers } = await post('/SetRunClassification/12/Confirm', {
        classification: 'Test',
        reset: 'None'
      })

      expect(headers.location).toBe(
        '/SetRunClassification/12/Confirm?classification=Test'
      )
      expect(calculatorApi.setRunClassification).not.toHaveBeenCalled()
    })

    test('Should make the change when the warning still holds', async () => {
      givenRun({ runClassification: 'Initial', runStatus: 'ShareBillingFile' })

      await post('/SetRunClassification/12/Confirm', {
        classification: 'Test',
        reset: 'DraftBillingFile'
      })

      expect(await classificationChanged()).toEqual({
        runId: 12,
        to: 'Test',
        reset: 'DraftBillingFile'
      })
    })

    test('Should read a reset it does not know as none', async () => {
      await post('/SetRunClassification/12/Confirm', {
        classification: 'Initial',
        reset: 'Bogus'
      })

      expect(calculatorApi.setRunClassification).toHaveBeenCalled()
    })

    test('Should go back to choosing when the classification is not offered', async () => {
      const { headers } = await post('/SetRunClassification/12/Confirm', {
        classification: 'Recalculation',
        reset: 'None'
      })

      expect(headers.location).toBe('/SetRunClassification/12')
      expect(calculatorApi.setRunClassification).not.toHaveBeenCalled()
    })

    test('Should send the user to the standard error page when the API does not make the change', async () => {
      calculatorApi.setRunClassification.mockResolvedValue(false)

      const { headers } = await post('/SetRunClassification/12/Confirm', {
        classification: 'Initial',
        reset: 'None'
      })

      expect(headers.location).toBe('/StandardError')
      expect(await classificationChanged()).toEqual({})
    })
  })

  describe('The changed page', () => {
    test.each([
      [
        'DraftBillingFile',
        [
          'Your billing decisions have been reset and the draft billing file has been deleted. You can no longer download or share it.',
          'The calculation and its results file have been kept. Its classification has been changed to Test.'
        ]
      ],
      [
        'BillingDecisions',
        [
          'Your billing decisions have been reset. The calculation and its results file have been kept. Its classification has changed to Test.'
        ]
      ],
      ['None', ["The run's classification has changed to Test."]]
    ])(
      'Should say the classification changed, with the %s reset',
      async (reset, paragraphs) => {
        givenRun({ runClassification: 'Test', runStatus: 'TestRunCompleted' })
        await setClassificationChanged({ runId: 12, to: 'Test', reset })

        const { statusCode, document } = await get(
          '/SetRunClassification/12/Changed'
        )

        expect(statusCode).toBe(statusCodes.ok)
        expect(document.title).toBe(
          'This calculation is now changed to Test - Calculate waste disposal fees'
        )
        expect(summary(document).at(-1)).toEqual([
          'Current classification',
          'Test'
        ])
        expect(textsOf(document.querySelectorAll('main p.govuk-body'))).toEqual(
          paragraphs
        )
        expect(
          linkByText(
            document,
            'Return to the calculation details'
          ).getAttribute('href')
        ).toBe('/CalculationRunDetails/12')
        expect(document.querySelector('.govuk-back-link')).toBeNull()
      }
    )

    test('Should keep the change for the run details page', async () => {
      givenRun({ runClassification: 'Test', runStatus: 'TestRunCompleted' })
      await setClassificationChanged({ runId: 12, to: 'Test', reset: 'None' })

      await get('/SetRunClassification/12/Changed')

      expect(await classificationChanged()).toEqual({
        runId: 12,
        to: 'Test',
        reset: 'None'
      })
    })

    test.each([
      ['another run', { runId: 99, to: 'Test', reset: 'DraftBillingFile' }],
      [
        'another classification',
        { runId: 12, to: 'Initial', reset: 'DraftBillingFile' }
      ]
    ])(
      'Should not say what was reset for a change to %s',
      async (_, change) => {
        givenRun({ runClassification: 'Test', runStatus: 'TestRunCompleted' })
        await setClassificationChanged(change)

        const { document } = await get('/SetRunClassification/12/Changed')

        expect(textsOf(document.querySelectorAll('main p.govuk-body'))).toEqual(
          ["The run's classification has changed to Test."]
        )
      }
    )

    test('Should send the user to the standard error page when the API gives no run', async () => {
      calculatorApi.getCalculatorRun.mockResolvedValue(null)

      const { headers } = await get('/SetRunClassification/12/Changed')

      expect(headers.location).toBe('/StandardError')
    })
  })
})
