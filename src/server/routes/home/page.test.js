import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  calculatorRun,
  calculatorRunsPage
} from '#/test-helpers/calculator-runs.js'
import { homePage, parseSort } from './page.js'

describe('#homePage', () => {
  let calculatorApi

  beforeEach(() => {
    calculatorApi = stubCalculatorApi()
  })

  function showHomePage(options = {}) {
    return homePage({
      accessToken: 'user-token',
      now: new Date('2026-10-01T12:00:00Z'),
      calculatorApi,
      relativeYearStartingMonth: 4,
      sessionRelativeYear: undefined,
      query: {},
      ...options
    })
  }

  describe('Financial year', () => {
    test('Should show the current year when the session has none, and keep it in the session', async () => {
      const { viewModel, session } = await showHomePage()

      expect(viewModel.financialYear).toBe('2026 to 2027')
      expect(session).toEqual({ relativeYear: 2026 })
    })

    test('Should show the year in the session', async () => {
      const { viewModel, session } = await showHomePage({
        sessionRelativeYear: 2024
      })

      expect(viewModel.financialYear).toBe('2024 to 2025')
      expect(session).toEqual({ relativeYear: 2024 })
    })

    test("Should ask the API about the year with the user's access token", async () => {
      await showHomePage({ sessionRelativeYear: 2024 })

      expect(calculatorApi.hasDefaultParameters).toHaveBeenCalledWith(
        'user-token',
        2024
      )
      expect(calculatorApi.hasLocalAuthorityDisposalCosts).toHaveBeenCalledWith(
        'user-token',
        2024
      )
      expect(calculatorApi.getCalculatorRuns).toHaveBeenCalledWith(
        'user-token',
        { relativeYear: 2024, pageNumber: 1, pageSize: 10, sort: 'Newest' }
      )
    })
  })

  describe('Tiles', () => {
    test.each([
      [true, true, true],
      [true, false, false],
      [false, true, false],
      [false, false, false]
    ])(
      'With default parameters %s and disposal costs %s, running a calculation is %s',
      async (hasDefaultParameters, hasLocalAuthorityDisposalCosts, canRun) => {
        calculatorApi.hasDefaultParameters.mockResolvedValue(
          hasDefaultParameters
        )
        calculatorApi.hasLocalAuthorityDisposalCosts.mockResolvedValue(
          hasLocalAuthorityDisposalCosts
        )

        const { viewModel } = await showHomePage()

        expect(viewModel).toMatchObject({
          hasDefaultParameters,
          hasLocalAuthorityDisposalCosts,
          canRunCalculation: canRun
        })
      }
    )
  })

  describe('Runs', () => {
    test('Should show each run with its tags and link', async () => {
      const createdAt = new Date('2026-04-02T09:05:00Z')
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([calculatorRun({ createdAt })])
      )

      const { viewModel } = await showHomePage()

      expect(viewModel.runs).toEqual([
        {
          classification: { text: 'Initial', classes: 'govuk-tag--purple' },
          name: 'April run',
          href: '/CalculationRunDetails/101',
          runId: 101,
          createdAt,
          createdBy: 'Test User',
          status: { text: 'Completed', classes: 'govuk-tag--green' }
        }
      ])
    })

    test('Should have no runs when the year has none', async () => {
      const { viewModel } = await showHomePage()

      expect(viewModel.runs).toEqual([])
      expect(viewModel.pagination.total).toBe(0)
    })

    test.each([
      [{}, { pageNumber: 1, pageSize: 10, sort: 'Newest' }],
      [
        { page: '2', pageSize: '25', sort: 'Oldest' },
        { pageNumber: 2, pageSize: 25, sort: 'Oldest' }
      ],
      [
        { page: 'x', pageSize: '20', sort: 'sideways' },
        { pageNumber: 1, pageSize: 10, sort: 'Newest' }
      ]
    ])(
      'Should ask for the runs on the page in the query %j',
      async (query, expected) => {
        await showHomePage({ query })

        expect(calculatorApi.getCalculatorRuns).toHaveBeenCalledWith(
          'user-token',
          { relativeYear: 2026, ...expected }
        )
      }
    )

    test('Should show the last page when the page asked for is past the end', async () => {
      calculatorApi.getCalculatorRuns
        .mockResolvedValueOnce(
          calculatorRunsPage([], { totalRecords: 30, pageNumber: 5 })
        )
        .mockResolvedValueOnce(
          calculatorRunsPage([calculatorRun()], {
            totalRecords: 30,
            pageNumber: 3
          })
        )

      const { viewModel } = await showHomePage({ query: { page: '5' } })

      expect(calculatorApi.getCalculatorRuns).toHaveBeenLastCalledWith(
        'user-token',
        { relativeYear: 2026, pageNumber: 3, pageSize: 10, sort: 'Newest' }
      )
      expect(viewModel.pagination).toMatchObject({ start: 21, end: 30 })
    })

    test('Should keep the sort and page size in the pagination links', async () => {
      calculatorApi.getCalculatorRuns.mockResolvedValue(
        calculatorRunsPage([], {
          totalRecords: 60,
          pageNumber: 1,
          pageSize: 25
        })
      )

      const { viewModel } = await showHomePage({
        query: { sort: 'oldest', pageSize: '25' }
      })

      expect(viewModel).toMatchObject({ sort: 'Oldest', pageSize: 25 })
      expect(viewModel.pagination.pages.next).toEqual({
        href: '/?sort=Oldest&page=2&pageSize=25'
      })
      expect(viewModel.pagination.pageSizes[2]).toEqual({
        size: 50,
        current: false,
        href: '/?sort=Oldest&page=1&pageSize=50'
      })
    })
  })

  test('Should be titled after its heading', async () => {
    const { viewModel } = await showHomePage()

    expect(viewModel.pageTitle).toBe('Manage waste disposal fee calculations')
  })
})

describe('#parseSort', () => {
  test.each([
    ['Newest', 'Newest'],
    ['Oldest', 'Oldest'],
    ['oldest', 'Oldest'],
    ['NEWEST', 'Newest'],
    [undefined, 'Newest'],
    ['1', 'Newest']
  ])('Should read %j as %s', (value, expected) => {
    expect(parseSort(value)).toBe(expected)
  })
})
