import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

describe('#runANewCalculation', () => {
  const calculatorApi = stubCalculatorApi()
  let accessToken
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({
      calculatorApi,
      clock: () => new Date('2026-10-01T12:00:00Z')
    })
    await server.initialize()
  })

  beforeEach(async () => {
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    calculatorApi.calculatorRunNameExists.mockReset().mockResolvedValue(false)
    calculatorApi.startCalculatorRun
      .mockReset()
      .mockResolvedValue({ started: true })
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function get(url) {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
    return { ...response, document: parseHtml(response.result) }
  }

  async function runCalculator(form) {
    const { document } = await get('/RunANewCalculation')
    const crumb = document.querySelector('input[name="crumb"]').value

    const response = await server.inject({
      method: 'POST',
      url: '/CalculationRun/RunCalculator',
      headers: { cookie },
      payload: { crumb, ...form }
    })
    return { ...response, document: parseHtml(response.result) }
  }

  function nameInput(document) {
    return document.querySelector('#calculation-name-1')
  }

  describe('The name page', () => {
    test('Should ask for a name for a run in the selected year', async () => {
      const { statusCode, document } = await get('/RunANewCalculation')

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Run the calculator - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('h1'))).toBe('Run the calculator')
      expect(textOf(document.querySelector('.govuk-caption-l'))).toBe(
        'Financial year 2026 to 2027'
      )
      expect(nameInput(document).name).toBe('CalculationName')
      // As in the .NET frontend, so the browser offers names typed before
      expect(nameInput(document).getAttribute('autocomplete')).toBe('name')
      expect(nameInput(document).value).toBe('')
      expect(
        textOf(document.querySelector('label[for="calculation-name-1"]'))
      ).toBe('Calculation name')
      expect(textOf(document.querySelector('#calculation-name-1-hint'))).toBe(
        'Give the calculation a name, so you can easily find it.'
      )
      expect(document.querySelector('form').getAttribute('action')).toBe(
        '/CalculationRun/RunCalculator'
      )
      expect(textOf(document.querySelector('#btnRunCalculator'))).toBe(
        'Run the calculator'
      )
      expect(document.querySelector('.govuk-error-summary')).toBeNull()
    })

    test('Should go back to the dashboard', async () => {
      const { document } = await get('/RunANewCalculation')

      expect(
        document.querySelector('.govuk-back-link').getAttribute('href')
      ).toBe('/')
    })
  })

  describe('Running the calculator', () => {
    test('Should start the run, with the name trimmed, for the selected year as the user', async () => {
      const { statusCode, headers } = await runCalculator({
        CalculationName: ' June run '
      })

      expect(calculatorApi.calculatorRunNameExists).toHaveBeenCalledWith(
        accessToken,
        'June run'
      )
      expect(calculatorApi.startCalculatorRun).toHaveBeenCalledWith(
        accessToken,
        {
          calculatorRunName: 'June run',
          relativeYear: 2026,
          createdBy: 'Jo Bloggs'
        }
      )
      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/Confirmation?calculationName=+June+run+')
    })

    test.each([
      ['', 'Enter a name for this calculation'],
      [
        'a'.repeat(101),
        'Calculation name must contain no more than 100 characters'
      ],
      ['June_run', 'Calculation name must only contain numbers and letters']
    ])(
      'Should show the error for %j, keeping what was typed',
      async (name, message) => {
        const { statusCode, document } = await runCalculator({
          CalculationName: name
        })

        expect(statusCode).toBe(statusCodes.ok)
        expect(document.title).toBe(
          'Error: Run the calculator - Calculate waste disposal fees'
        )
        const summaryLink = document.querySelector('.govuk-error-summary a')
        expect(textOf(summaryLink)).toBe(message)
        expect(summaryLink.getAttribute('href')).toBe('#calculation-name-1')
        expect(textOf(document.querySelector('.govuk-error-message'))).toBe(
          `Error: ${message}`
        )
        expect(nameInput(document).value).toBe(name)
        expect(nameInput(document).classList).toContain('govuk-input--error')
        expect(calculatorApi.startCalculatorRun).not.toHaveBeenCalled()
      }
    )

    test('Should ask for a name when the form has none', async () => {
      const { document } = await runCalculator({})

      expect(textOf(document.querySelector('.govuk-error-summary a'))).toBe(
        'Enter a name for this calculation'
      )
      expect(calculatorApi.calculatorRunNameExists).not.toHaveBeenCalled()
    })

    test('Should say when a run already has the name', async () => {
      calculatorApi.calculatorRunNameExists.mockResolvedValue(true)

      const { document } = await runCalculator({ CalculationName: 'June run' })

      expect(textOf(document.querySelector('.govuk-error-summary a'))).toBe(
        'There is already a calculation with this name'
      )
      expect(nameInput(document).value).toBe('June run')
      expect(calculatorApi.startCalculatorRun).not.toHaveBeenCalled()
    })

    test("Should say it's unable to run the calculator, with the API's reason", async () => {
      calculatorApi.startCalculatorRun.mockResolvedValue({
        started: false,
        message: 'The calculator is already running'
      })

      const { statusCode, document } = await runCalculator({
        CalculationName: 'June run'
      })

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Unable to run calculator - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('h1'))).toBe(
        'Unable to run calculator'
      )
      expect(textOf(document.querySelector('h1 + p'))).toBe(
        'The calculator is already running'
      )
      expect(
        linkByText(document, 'Return to dashboard').getAttribute('href')
      ).toBe('/')
      expect(
        document.querySelector('.govuk-back-link').getAttribute('href')
      ).toBe('/')
    })

    test.each(['calculatorRunNameExists', 'startCalculatorRun'])(
      'Should send the user to the standard error page when %s fails',
      async (call) => {
        calculatorApi[call].mockRejectedValue(
          new Error('Calculator API failed')
        )

        const { statusCode, headers } = await runCalculator({
          CalculationName: 'June run'
        })

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/StandardError')
      }
    )
  })

  describe('The run started page', () => {
    test('Should say the run is running, with its name and year', async () => {
      const { statusCode, document } = await get(
        '/Confirmation?calculationName=June%20run'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Your new calculation is running - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('.govuk-panel__title'))).toBe(
        'Your new calculation is running'
      )
      expect(textOf(document.querySelector('.govuk-panel__body'))).toBe(
        'Calculation referenceJune run'
      )
      expect(textOf(document.querySelector('.govuk-panel__body strong'))).toBe(
        'June run'
      )
      expect(textOf(document.querySelector('.govuk-table__header'))).toBe(
        'Financial year'
      )
      expect(textOf(document.querySelector('.govuk-table__cell'))).toBe(
        '2026 to 2027'
      )
      expect(
        linkByText(document, 'Return to dashboard').getAttribute('href')
      ).toBe('/')
      expect(document.querySelector('.govuk-back-link')).toBeNull()
    })

    test('Should show the name as text', async () => {
      const { document } = await get(
        '/Confirmation?calculationName=%3Cb%3EJune%3C%2Fb%3E'
      )

      expect(document.querySelector('.govuk-panel__body b')).toBeNull()
      expect(textOf(document.querySelector('.govuk-panel__body strong'))).toBe(
        '<b>June</b>'
      )
    })

    test('Should show no name when there is none', async () => {
      const { document } = await get('/Confirmation')

      expect(textOf(document.querySelector('.govuk-panel__body strong'))).toBe(
        ''
      )
    })
  })
})
