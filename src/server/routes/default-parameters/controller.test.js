import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  defaultParameter,
  defaultParameterSet
} from '#/test-helpers/default-parameters.js'
import {
  headingByText,
  linkByText,
  parseHtml,
  textOf,
  textsOf
} from '#/test-helpers/html.js'

describe('#viewDefaultParametersController', () => {
  const calculatorApi = stubCalculatorApi()
  let accessToken
  let now
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({ calculatorApi, clock: () => now })
    await server.initialize()
  })

  beforeEach(async () => {
    now = new Date('2026-10-01T12:00:00Z')
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    calculatorApi.getDefaultParameters.mockResolvedValue(defaultParameterSet())
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function getPage() {
    const response = await server.inject({
      method: 'GET',
      url: '/ViewDefaultParameters',
      headers: { cookie }
    })

    return { ...response, document: parseHtml(response.result) }
  }

  function summaryRows(document, sectionName) {
    const list = headingByText(document, sectionName).nextElementSibling
    return [...list.querySelectorAll('.govuk-summary-list__row')].map((row) => [
      textOf(row.querySelector('dt.govuk-summary-list__key')),
      textOf(row.querySelector('dd.govuk-summary-list__actions'))
    ])
  }

  test('Should ask for the parameters as the signed-in user', async () => {
    await getPage()

    expect(calculatorApi.getDefaultParameters).toHaveBeenCalledWith(
      accessToken,
      expect.anything()
    )
  })

  test('Should show the financial year, title and back link', async () => {
    const { statusCode, document } = await getPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe(
      'Default calculator parameters - Calculate waste disposal fees'
    )
    expect(textOf(document.querySelector('.govuk-caption-l'))).toBe(
      'Financial year 2026 to 2027'
    )
    expect(document.querySelector('h1').textContent).toBe(
      'Default calculator parameters'
    )
    expect(linkByText(document, 'Back').getAttribute('href')).toBe('/')
  })

  test('Should say who last updated them and when, in London time', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([
      defaultParameter({
        createdBy: 'Test User',
        createdAt: new Date('2026-07-01T09:05:00Z')
      })
    ])

    const { document } = await getPage()

    expect(textOf(document.querySelector('h1').nextElementSibling)).toBe(
      'Last updated by Test User at 10:05 on 1 July 2026'
    )
  })

  test('Should show each type of parameter in order, with exact headings', async () => {
    const { document } = await getPage()

    expect(
      [...document.querySelectorAll('h2.govuk-heading-l')].map(
        (heading) => heading.textContent
      )
    ).toEqual([
      'Communication costs by material',
      'Communication costs by country',
      'Scheme administrator operating costs',
      'Local authority data preparation costs',
      'Scheme setup costs',
      'Late reporting tonnage',
      'Bad debt provision',
      'Materiality threshold',
      'Tonnage change threshold',
      'Red modulation factor',
      'Cut-off date'
    ])
  })

  test('Should show costs and amounts in pounds, percents to 2 places and the rest as they are', async () => {
    const { document } = await getPage()

    expect(summaryRows(document, 'Communication costs by material')).toEqual([
      ['Aluminium', '£2,870.00'],
      ['Glass', '-£1.00']
    ])
    expect(summaryRows(document, 'Communication costs by country')).toEqual([
      ['England', '£1,234,567.89']
    ])
    expect(
      summaryRows(document, 'Scheme administrator operating costs')
    ).toEqual([['England', '£1.01']])
    expect(summaryRows(document, 'Materiality threshold')).toEqual([
      ['Amount Increase', '£1,000.00'],
      ['Percent Decrease', '-12.50%']
    ])
    expect(summaryRows(document, 'Tonnage change threshold')).toEqual([
      ['Amount Increase', '£25.00']
    ])
    expect(summaryRows(document, 'Red modulation factor')).toEqual([
      ['Factor', '1.200']
    ])
    expect(summaryRows(document, 'Cut-off date')).toEqual([
      ['Optional Date', 'NA']
    ])
  })

  test('Should give each value its own id', async () => {
    const { document } = await getPage()

    expect(textOf(document.getElementById('parameter-value-COMC-AL'))).toBe(
      '£2,870.00'
    )
    expect(textOf(document.getElementById('parameter-value-LRET-GL-A'))).toBe(
      '9,121,191.500'
    )
  })

  test('Should show late reporting tonnage as a table of each material', async () => {
    const { document } = await getPage()

    const table = headingByText(
      document,
      'Late reporting tonnage'
    ).nextElementSibling
    expect(textOf(table.querySelector('caption'))).toBe(
      'Late reporting tonnage default parameters with RAG modulation'
    )
    expect(
      [...table.querySelectorAll('thead th')].map((header) => header.id)
    ).toEqual([
      'material_tonnage_header',
      'red_tonnage_header',
      'amber_tonnage_header',
      'green_tonnage_header'
    ])
    expect(
      [...table.querySelectorAll('tbody tr')].map((row) =>
        textsOf(row.children)
      )
    ).toEqual([
      ['Aluminium', '496,108.000', '696,108.000', '996,108.000'],
      ['Glass', '3,121,191.200', '9,121,191.500', '921,191.200']
    ])
    expect(
      [...table.querySelectorAll('tbody th')].map((header) => header.id)
    ).toEqual(['material_tonnage_header_row', 'material_tonnage_header_row'])
  })

  test('Should link to uploading new parameters and back to the dashboard', async () => {
    const { document } = await getPage()

    expect(
      linkByText(document, 'Upload new parameters').getAttribute('href')
    ).toBe('/DefaultParametersUploadFile')
    expect(linkByText(document, 'Back to dashboard').getAttribute('href')).toBe(
      '/'
    )
  })

  test('Should say they are not set', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue(null)

    const { document } = await getPage()

    expect(textOf(document.querySelector('.govuk-caption-xl'))).toBe(
      'Default parameters have not been set.'
    )
    expect(textOf(document.querySelector('.govuk-caption-xl ~ p'))).toBe(
      'You will need to upload a CSV file using the default parameters template to set them before you can run any calculations.'
    )
    expect(
      linkByText(document, 'default parameters template').getAttribute('href')
    ).toBe('/DefaultParametersUploadFile/DownloadCsvTemplate')
    expect(document.querySelector('h2.govuk-heading-l')).toBeNull()
    expect(document.body.textContent).not.toContain('Last updated')
  })

  test('Should show the year from the session', async () => {
    const yearCookie = cookie
    now = new Date('2027-05-01T12:00:00Z')
    // The home page keeps the year it shows in the session
    calculatorApi.getDefaultParameters.mockResolvedValue([])
    await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: yearCookie }
    })

    const { document } = await getPage()

    expect(textOf(document.querySelector('.govuk-caption-l'))).toBe(
      'Financial year 2027 to 2028'
    )
  })

  test('Should show the error page for a value that is not a number', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([
      defaultParameter({ parameterValue: 'lots' })
    ])

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/StandardError')
  })

  test('Should show the error page when the API cannot be reached', async () => {
    calculatorApi.getDefaultParameters.mockRejectedValue(
      new Error('Calculator API could not be reached')
    )

    const { statusCode, headers } = await getPage()

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/StandardError')
  })
})
