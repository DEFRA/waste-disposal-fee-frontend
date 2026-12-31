import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import {
  fakeAccessToken,
  fakeEntraIdFetch
} from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { calculatorRun } from '#/test-helpers/calculator-runs.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

describe('#calculationRunDelete', () => {
  const calculatorApi = stubCalculatorApi()
  const loggedError = vi.fn()
  let accessToken
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({
      calculatorApi,
      clock: () => new Date('2026-10-01T12:00:00Z')
    })
    server.ext('onPreHandler', (request, h) => {
      request.logger.error = loggedError
      return h.continue
    })
    await server.initialize()
  })

  beforeEach(async () => {
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    loggedError.mockReset()
    calculatorApi.deleteCalculatorRun.mockReset().mockResolvedValue(undefined)
    givenRun()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function givenRun(fields = {}) {
    calculatorApi.getCalculatorRun.mockReset().mockResolvedValue(
      calculatorRun({
        runId: 12,
        runName: 'June run',
        relativeYear: 2026,
        runClassification: 'Test',
        runStatus: 'TestRunCompleted',
        billingFile: null,
        ...fields
      })
    )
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

  // Any page with a form gives the CSRF token
  async function csrfToken() {
    const { document } = await get('/RunANewCalculation')
    return document.querySelector('input[name="crumb"]').value
  }

  async function deleteRun(form) {
    const crumb = await csrfToken()
    const response = await server.inject({
      method: 'POST',
      url: '/CalculationRunDelete',
      headers: { cookie },
      payload: { crumb, ...form }
    })
    return { ...response, document: parseHtml(response.result) }
  }

  function summary(document) {
    return [...document.querySelectorAll('.govuk-summary-list__row')].map(
      (row) => [
        textOf(row.querySelector('dt')),
        textOf(row.querySelector('dd'))
      ]
    )
  }

  describe('The delete page', () => {
    test('Should ask the user to confirm deleting the run', async () => {
      const { statusCode, document } = await get('/CalculationRunDelete/12')

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Are you sure you want to delete this calculation? - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('h1'))).toBe(
        'Are you sure you want to delete this calculation?'
      )
      expect(summary(document)).toEqual([
        ['Run name', 'June run'],
        ['Calculation ID', '12'],
        ['Financial year', '2026 to 2027'],
        ['Classification', 'Test']
      ])
      expect(textOf(document.querySelector('main p.govuk-body'))).toBe(
        'Check that you have selected the correct calculation before deleting it.'
      )
      const form = document.querySelector('form')
      expect(form.getAttribute('action')).toBe('/CalculationRunDelete')
      expect(form.querySelector('input[name="RunId"]').value).toBe('12')
      expect(textOf(document.querySelector('#btnDelete'))).toBe(
        'Delete calculation'
      )
      expect(linkByText(document, 'Cancel').getAttribute('href')).toBe(
        '/CalculationRunDetails/12'
      )
      expect(
        document.querySelector('.govuk-back-link').getAttribute('href')
      ).toBe('/CalculationRunDetails/12')
    })

    test.each([
      ['None', null, 'You cannot undo this deletion.'],
      ['Test', null, 'You cannot undo this deletion.'],
      [
        'Initial',
        null,
        'You cannot undo this deletion. Any billing decisions for this calculation will be lost.'
      ],
      [
        'Recalculation',
        { isLatest: true },
        'You cannot undo this deletion. Any billing decisions or draft billing file for this calculation will be lost.'
      ]
    ])(
      'Should warn what deleting a %s run loses',
      async (runClassification, billingFile, warning) => {
        givenRun({ runClassification, billingFile })

        const { document } = await get('/CalculationRunDelete/12')

        expect(
          textOf(document.querySelector('.govuk-warning-text__text'))
        ).toBe(`Warning ${warning}`)
      }
    )

    test('Should call an unclassified run Unclassified', async () => {
      givenRun({ runClassification: 'None' })

      const { document } = await get('/CalculationRunDelete/12')

      expect(summary(document).at(-1)).toEqual([
        'Classification',
        'Unclassified'
      ])
    })

    test('Should send the user to the dashboard when the API gives no run', async () => {
      calculatorApi.getCalculatorRun.mockResolvedValue(null)

      const { statusCode, headers } = await get('/CalculationRunDelete/12')

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/')
    })

    test('Should not find the page for a run ID that is not a number', async () => {
      const { statusCode } = await get('/CalculationRunDelete/abc')

      expect(statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('Deleting the run', () => {
    test('Should delete the run and say so', async () => {
      const { statusCode, document } = await deleteRun({ RunId: '12' })

      expect(calculatorApi.deleteCalculatorRun).toHaveBeenCalledWith(
        accessToken,
        12
      )
      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Calculation deleted - Calculate waste disposal fees'
      )
      expect(summary(document)).toEqual([
        ['Run name', 'June run'],
        ['Calculation ID', '12'],
        ['Financial year', '2026 to 2027']
      ])
      expect(textOf(document.querySelector('main p.govuk-body'))).toBe(
        'The calculation has been removed from the dashboard.'
      )
      expect(
        linkByText(document, 'Return to the dashboard').getAttribute('href')
      ).toBe('/')
      expect(document.querySelector('.govuk-back-link')).toBeNull()
    })

    test('Should send the user to the standard error page, and log the run and why, when the API cannot delete it', async () => {
      const cause = new Error(
        'Calculator API DELETE /v1/calculatorRuns/12 failed (422 ): Its billing file has been shared'
      )
      calculatorApi.deleteCalculatorRun.mockRejectedValue(cause)

      const { statusCode, headers } = await deleteRun({ RunId: '12' })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/StandardError')
      expect(loggedError).toHaveBeenCalledWith(
        cause,
        'Could not delete run 12: Calculator API DELETE /v1/calculatorRuns/12 failed (422 ): Its billing file has been shared'
      )
    })

    test('Should send the user to the standard error page when the API gives no run', async () => {
      calculatorApi.getCalculatorRun.mockResolvedValue(null)

      const { headers } = await deleteRun({ RunId: '12' })

      expect(headers.location).toBe('/StandardError')
      expect(calculatorApi.deleteCalculatorRun).not.toHaveBeenCalled()
    })

    test.each([undefined, '', 'abc', '0'])(
      'Should send the user to the standard error page for the run ID %j',
      async (RunId) => {
        const { headers } = await deleteRun(
          RunId === undefined ? {} : { RunId }
        )

        expect(headers.location).toBe('/StandardError')
        expect(calculatorApi.deleteCalculatorRun).not.toHaveBeenCalled()
      }
    )

    test('Should not delete the run when the sign-in has expired, and return the user to the delete page after signing in again', async () => {
      const crumb = await csrfToken()
      ;({ cookie } = await signIn(server, {
        cookie,
        accessToken: fakeAccessToken({ expiresIn: 60 })
      }))
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        fakeEntraIdFetch({
          tokenError: Response.json({ error: 'invalid_grant' }, { status: 400 })
        })
      )

      const response = await server.inject({
        method: 'POST',
        url: '/CalculationRunDelete',
        headers: {
          cookie,
          host: 'calculator.test',
          referer: 'https://calculator.test/CalculationRunDelete/12'
        },
        payload: { crumb, RunId: '12' }
      })
      fetchSpy.mockRestore()

      expect(response.statusCode).toBe(statusCodes.redirect)
      expect(response.headers.location).toBe('/auth/sign-in')
      expect(calculatorApi.deleteCalculatorRun).not.toHaveBeenCalled()
      const { response: afterSignIn } = await signIn(server, {
        cookie: mergeCookies(cookie, sessionCookie(response))
      })
      expect(afterSignIn.headers.location).toBe('/CalculationRunDelete/12')
    })
  })
})
