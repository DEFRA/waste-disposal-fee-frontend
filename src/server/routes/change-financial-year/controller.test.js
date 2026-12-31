import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

describe('#changeFinancialYear', () => {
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
    calculatorApi.getRelativeYears.mockResolvedValue([2025])
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function getPage() {
    const response = await server.inject({
      method: 'GET',
      url: '/ChangeFinancialYear',
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))
    return { ...response, document: parseHtml(response.result) }
  }

  async function setYear(form) {
    const { document } = await getPage()
    const crumb = document.querySelector('input[name="crumb"]').value

    const response = await server.inject({
      method: 'POST',
      url: '/ChangeFinancialYear',
      headers: { cookie },
      payload: { crumb, ...form }
    })
    return { ...response, document: parseHtml(response.result) }
  }

  function radios(document) {
    return [...document.querySelectorAll('input[type="radio"]')].map(
      (radio) => ({
        id: radio.id,
        name: radio.name,
        value: radio.value,
        checked: radio.checked,
        label: textOf(document.querySelector(`label[for="${radio.id}"]`))
      })
    )
  }

  test('Should ask which year, offering each year newest first with none chosen', async () => {
    const { statusCode, document } = await getPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe(
      'Which financial year do you want to manage? - Calculate waste disposal fees'
    )
    expect(
      textOf(document.querySelector('legend.govuk-fieldset__legend--l h1'))
    ).toBe('Which financial year do you want to manage?')
    expect(radios(document)).toEqual([
      {
        id: 'RelativeYear',
        name: 'RelativeYear',
        value: '2026',
        checked: false,
        label: '2026 to 2027'
      },
      {
        id: 'RelativeYear-2025',
        name: 'RelativeYear',
        value: '2025',
        checked: false,
        label: '2025 to 2026'
      }
    ])
    expect(document.querySelector('form').getAttribute('action')).toBe(
      '/ChangeFinancialYear'
    )
    expect(textOf(document.querySelector('form button'))).toBe(
      'Set financial year'
    )
    expect(calculatorApi.getRelativeYears).toHaveBeenCalledWith(accessToken)
  })

  test('Should link back to the home page', async () => {
    const { document } = await getPage()

    expect(
      linkByText(document, 'Return to dashboard').getAttribute('href')
    ).toBe('/')
  })

  test('Should keep the chosen year and show it on the home page', async () => {
    const { statusCode, headers } = await setYear({ RelativeYear: '2025' })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/')

    const home = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(calculatorApi.hasDefaultParameters).toHaveBeenCalledWith(
      accessToken,
      2025
    )
    expect(textOf(parseHtml(home.result).querySelector('main'))).toContain(
      'Financial year 2025 to 2026'
    )
  })

  test.each([
    {
      url: '/ViewDefaultParameters',
      apiCall: 'getDefaultParameters'
    },
    {
      url: '/ViewLocalAuthorityDisposalCosts',
      apiCall: 'getLocalAuthorityDisposalCosts'
    }
  ])('Should show the chosen year on $url', async ({ url, apiCall }) => {
    await setYear({ RelativeYear: '2025' })

    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })

    expect(calculatorApi[apiCall]).toHaveBeenCalledWith(accessToken, 2025)
    expect(textOf(parseHtml(result).querySelector('main'))).toContain(
      '2025 to 2026'
    )
  })

  test('Should keep the year when the user returns to the home page without choosing', async () => {
    await setYear({ RelativeYear: '2025' })
    await getPage()

    await server.inject({ method: 'GET', url: '/', headers: { cookie } })

    expect(calculatorApi.hasDefaultParameters).toHaveBeenLastCalledWith(
      accessToken,
      2025
    )
  })

  test('Should not choose a year when the page opens again', async () => {
    await setYear({ RelativeYear: '2025' })

    const { document } = await getPage()

    expect(radios(document).filter(({ checked }) => checked)).toEqual([])
  })

  test('Should show the error when no year is chosen', async () => {
    const { statusCode, document } = await setYear({})

    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe(
      'Error: Which financial year do you want to manage? - Calculate waste disposal fees'
    )
    const summary = document.querySelector('.govuk-error-summary')
    expect(textOf(summary.querySelector('h2'))).toBe('There is a problem')
    expect(
      linkByText(
        summary,
        'Select the financial year you want to manage'
      ).getAttribute('href')
    ).toBe('#RelativeYear')
    expect(textOf(document.querySelector('#relative-year-error'))).toBe(
      'Error: Select the financial year you want to manage'
    )
    expect(
      document.querySelector('fieldset').getAttribute('aria-describedby')
    ).toBe('relative-year-error')
    expect(radios(document).filter(({ checked }) => checked)).toEqual([])
  })

  test('Should keep the year in the session as it was when no year is chosen', async () => {
    await setYear({ RelativeYear: '2025' })
    await setYear({ RelativeYear: '2024' })

    await server.inject({ method: 'GET', url: '/', headers: { cookie } })

    expect(calculatorApi.hasDefaultParameters).toHaveBeenLastCalledWith(
      accessToken,
      2025
    )
  })

  test('Should show the error page when the API cannot be reached', async () => {
    calculatorApi.getRelativeYears.mockRejectedValue(
      new Error('Calculator API /v1/RelativeYears could not be reached')
    )

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/StandardError')
  })
})
