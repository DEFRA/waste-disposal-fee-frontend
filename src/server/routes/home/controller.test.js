import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  headingByText,
  linkByText,
  parseHtml,
  textOf,
  textsOf
} from '#/test-helpers/html.js'
import {
  calculatorRun,
  calculatorRunsPage
} from '#/test-helpers/calculator-runs.js'

describe('#homeController', () => {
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
    calculatorApi.hasDefaultParameters.mockResolvedValue(true)
    calculatorApi.hasLocalAuthorityDisposalCosts.mockResolvedValue(true)
    calculatorApi.getCalculatorRuns.mockResolvedValue(calculatorRunsPage([]))
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function getHomePage(url = '/') {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })

    return { ...response, document: parseHtml(response.result) }
  }

  function financialYearLine(document) {
    return textOf(linkByText(document, 'Change financial year').closest('p'))
  }

  describe('Financial year', () => {
    test('Should show the current financial year', async () => {
      const { document } = await getHomePage()

      expect(financialYearLine(document)).toBe(
        'Financial year 2026 to 2027 Change financial year'
      )
    })

    test('Should keep showing the same year from the session', async () => {
      await getHomePage()
      now = new Date('2027-05-01T12:00:00Z')

      const { document } = await getHomePage()

      expect(financialYearLine(document)).toContain('2026 to 2027')
      expect(calculatorApi.hasDefaultParameters).toHaveBeenLastCalledWith(
        accessToken,
        2026
      )
    })
  })

  describe('Tiles', () => {
    test('Should link to view the default parameters and disposal costs, and to run a calculation, when both are set', async () => {
      const { document } = await getHomePage()

      expect(
        headingByText(document, 'Manage waste disposal fee calculations')
          .tagName
      ).toBe('H1')
      expect(headingByText(document, 'Run a new calculation').tagName).toBe(
        'H2'
      )
      expect(
        [...document.querySelectorAll('.tile')].map((tile) => [
          tile.id,
          textOf(tile.querySelector('h3'))
        ])
      ).toEqual([
        ['default-parameters-tile', 'Default parameters'],
        ['disposal-costs-tile', 'Manage local authority disposal costs'],
        ['run-calculation-tile', 'Run a waste disposal fee calculation']
      ])
      expect(document.querySelectorAll('.tile .tile__footer')).toHaveLength(3)
      expect(
        linkByText(document, 'View and update default parameters').getAttribute(
          'href'
        )
      ).toBe('/ViewDefaultParameters')
      expect(
        linkByText(
          document,
          'View and update default disposal costs'
        ).getAttribute('href')
      ).toBe('/ViewLocalAuthorityDisposalCosts')
      expect(
        linkByText(document, 'Run a calculation').getAttribute('href')
      ).toBe('/RunANewCalculation')
    })

    test('Should say what is not set, and link to set it, when neither is set', async () => {
      calculatorApi.hasDefaultParameters.mockResolvedValue(false)
      calculatorApi.hasLocalAuthorityDisposalCosts.mockResolvedValue(false)

      const { document } = await getHomePage()
      const tiles = textsOf(document.querySelectorAll('.tile'))

      expect(tiles).toEqual([
        'Default parameters No default parameters are currently set for this financial year. Set default parameters',
        'Manage local authority disposal costs No local authority disposal costs have been set Set the disposal costs',
        'Run a waste disposal fee calculation Set default parameters and local authority disposal costs before running a calculation.'
      ])
      expect(
        linkByText(document, 'Set default parameters').getAttribute('href')
      ).toBe('/DefaultParametersUploadFile')
      expect(
        linkByText(document, 'Set the disposal costs').getAttribute('href')
      ).toBe('/LocalAuthorityUploadFile')
      expect(linkByText(document, 'Run a calculation')).toBeUndefined()
    })
  })

  describe('No runs', () => {
    test('Should say there are no calculations for the year, with no table or sort', async () => {
      const { document } = await getHomePage()

      expect(
        headingByText(document, 'There are no calculations for 2026 to 2027')
      ).toBeDefined()
      expect(textOf(document.querySelector('main'))).toContain(
        'When you run a waste disposal fee calculation, it will appear here.'
      )
      expect(document.querySelector('table')).toBeNull()
      expect(document.querySelector('select')).toBeNull()
    })
  })

  describe('Runs', () => {
    test('Should list the runs in a table', async () => {
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([
          calculatorRun(),
          calculatorRun({
            runId: 102,
            runName: 'Running now',
            runClassification: 'None',
            runStatus: 'Unknown'
          })
        ])
      )

      const { document } = await getHomePage()
      const table = document.querySelector('table')

      expect(table.id).toBe('runs-table')
      expect(table.classList).toContain('runs-table')
      const rows = [...table.querySelectorAll('tbody tr')]

      expect(textOf(table.querySelector('caption'))).toBe(
        'Calculations for 2026 to 2027'
      )
      expect(textsOf(table.querySelectorAll('thead th'))).toEqual([
        'Classification',
        'Name',
        'Calculation ID',
        'Run date and time',
        'Run by',
        'Status'
      ])
      expect(textsOf(rows[0].querySelectorAll('td'))).toEqual([
        'Initial',
        'April run',
        '101',
        '01.07.2026 at 10:05',
        'Test User',
        'Completed'
      ])
      expect(linkByText(rows[0], 'April run').getAttribute('href')).toBe(
        '/CalculationRunDetails/101'
      )
      expect(document.querySelector('#run-101-classification').className).toBe(
        'govuk-tag govuk-tag--purple'
      )
      expect(document.querySelector('#run-101-status').className).toBe(
        'govuk-tag govuk-tag--green'
      )
      expect(document.querySelector('#run-102-classification').className).toBe(
        'govuk-tag'
      )
      expect(textsOf(rows[1].querySelectorAll('td'))).toEqual([
        'Unclassified',
        'Running now',
        '102',
        '01.07.2026 at 10:05',
        'Test User',
        ''
      ])
      expect(rows[1].querySelector('a')).toBeNull()
    })

    test('Should offer to sort the runs, keeping the page size', async () => {
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([calculatorRun()], { pageSize: 25 })
      )

      const { document } = await getHomePage('/?sort=Oldest&pageSize=25')
      const form = document.querySelector('form')
      const select = document.querySelector('#sort')

      expect(form.getAttribute('method')).toBe('get')
      expect(form.getAttribute('action')).toBe('/')
      expect(textOf(document.querySelector('label[for="sort"]'))).toBe(
        'Sort by'
      )
      expect(select.getAttribute('name')).toBe('sort')
      expect(
        [...select.options].map((option) => [
          option.value,
          option.text.trim(),
          option.selected
        ])
      ).toEqual([
        ['Newest', 'Newest first', false],
        ['Oldest', 'Oldest first', true]
      ])
      expect(form.querySelector('input[name="pageSize"]').value).toBe('25')
      expect(textOf(form.querySelector('button[type="submit"]'))).toBe(
        'Apply sort'
      )
    })

    test('Should show the pagination under the runs', async () => {
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([calculatorRun()], {
          totalRecords: 1234,
          pageNumber: 2
        })
      )

      const { document } = await getHomePage('/?page=2')

      expect(
        document.querySelector('nav[aria-label="Pagination"]')
      ).not.toBeNull()
      expect(textOf(document.querySelector('main'))).toContain(
        'Showing 11 to 20 of 1,234 results'
      )
    })

    test("Should escape a run's name", async () => {
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([calculatorRun({ runName: '<b>Bold</b> & run' })])
      )

      const { document } = await getHomePage()

      expect(linkByText(document, '<b>Bold</b> & run')).toBeDefined()
      expect(document.querySelector('tbody b')).toBeNull()
    })
  })

  test('Should show the problem with the service page when the Calculator API cannot be reached', async () => {
    calculatorApi.getCalculatorRuns.mockRejectedValue(
      new Error(
        'Calculator API /v1/calculatorRuns could not be reached (fetch failed: ECONNREFUSED)'
      )
    )

    const { result, statusCode } = await getHomePage()

    expect(statusCode).toBe(statusCodes.internalServerError)
    expect(result).toContain('Sorry, there is a problem with the service')
    expect(result).not.toContain('ECONNREFUSED')
  })
})
