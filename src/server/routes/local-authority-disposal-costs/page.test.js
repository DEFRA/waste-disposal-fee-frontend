import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  disposalCost,
  disposalCostSet
} from '#/test-helpers/local-authority-disposal-costs.js'
import { nationSections, viewLocalAuthorityDisposalCostsPage } from './page.js'

describe('#nationSections', () => {
  test('Should group the costs by nation, in the order each first comes, keeping the API order', () => {
    const sections = nationSections([
      disposalCost({
        lapcapTempUniqueRef: 'WLS-WD',
        country: 'Wales',
        material: 'Wood'
      }),
      disposalCost({
        lapcapTempUniqueRef: 'ENG-OT',
        material: 'Other',
        totalCost: 1.5
      }),
      disposalCost({ lapcapTempUniqueRef: 'WLS-AL', country: 'Wales' }),
      disposalCost({ lapcapTempUniqueRef: 'ENG-AL' })
    ])

    expect(sections).toEqual([
      {
        name: 'Wales',
        rows: [
          { id: 'WLS-WD', material: 'Wood', totalCost: '5000' },
          { id: 'WLS-AL', material: 'Aluminium', totalCost: '5000' }
        ]
      },
      {
        name: 'England',
        rows: [
          { id: 'ENG-OT', material: 'Other', totalCost: '1.5' },
          { id: 'ENG-AL', material: 'Aluminium', totalCost: '5000' }
        ]
      }
    ])
  })

  test('Should refuse a cost that is not a number', () => {
    expect(() => nationSections([disposalCost({ totalCost: 'lots' })])).toThrow(
      '"lots" is not a decimal number'
    )
  })
})

describe('#viewLocalAuthorityDisposalCostsPage', () => {
  let calculatorApi

  beforeEach(() => {
    calculatorApi = stubCalculatorApi()
    calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue(
      disposalCostSet()
    )
  })

  function viewPage(fields = {}) {
    return viewLocalAuthorityDisposalCostsPage({
      accessToken: 'user-token',
      now: new Date('2026-10-01T12:00:00Z'),
      calculatorApi,
      relativeYearStartingMonth: 4,
      sessionRelativeYear: undefined,
      ...fields
    })
  }

  test("Should ask for the current year's costs", async () => {
    await viewPage()

    expect(calculatorApi.getLocalAuthorityDisposalCosts).toHaveBeenCalledWith(
      expect.anything(),
      2026
    )
  })

  test('Should use the year in the session', async () => {
    const { viewModel } = await viewPage({ sessionRelativeYear: 2025 })

    expect(calculatorApi.getLocalAuthorityDisposalCosts).toHaveBeenCalledWith(
      expect.anything(),
      2025
    )
    expect(viewModel.financialYear).toBe('2025 to 2026')
  })

  test('Should say who last updated them and when, from the first cost', async () => {
    const createdAt = new Date('2026-07-01T09:05:00Z')
    calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue([
      disposalCost({ createdBy: 'First User', createdAt }),
      disposalCost({ createdBy: 'Second User' })
    ])

    const { viewModel } = await viewPage()

    expect(viewModel).toMatchObject({
      isSet: true,
      lastUpdatedBy: 'First User',
      lastUpdatedAt: createdAt
    })
  })

  test.each([
    ['an empty list', []],
    ['nothing, as for an API error', null]
  ])(
    'Should say they are not set when the API gives %s',
    async (_case, costs) => {
      calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue(costs)

      const { viewModel } = await viewPage()

      expect(viewModel).toMatchObject({ isSet: false, nations: [] })
    }
  )
})
