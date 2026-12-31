import {
  changeFinancialYearPage,
  offeredRelativeYears,
  setFinancialYear
} from './page.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'

const calculatorApi = stubCalculatorApi()
const inputs = {
  accessToken: 'user-access-token',
  calculatorApi,
  now: new Date('2026-10-01T12:00:00Z'),
  relativeYearStartingMonth: 4
}

beforeEach(() => {
  calculatorApi.getRelativeYears.mockResolvedValue([2025, 2026])
})

describe('#offeredRelativeYears', () => {
  test.each([
    { apiRelativeYears: [], expected: [2026] },
    { apiRelativeYears: [2026], expected: [2026] },
    { apiRelativeYears: [2024, 2025], expected: [2026, 2025, 2024] },
    { apiRelativeYears: [2025, 2027, 2028], expected: [2026, 2025] },
    { apiRelativeYears: [2025, 2025, 2026], expected: [2026, 2025] }
  ])(
    'Should offer $expected from the API years $apiRelativeYears in 2026',
    ({ apiRelativeYears, expected }) => {
      expect(offeredRelativeYears(apiRelativeYears, 2026)).toEqual(expected)
    }
  )
})

describe('#changeFinancialYearPage', () => {
  test('Should ask the API for the years as the signed-in user', async () => {
    await changeFinancialYearPage(inputs)

    expect(calculatorApi.getRelativeYears).toHaveBeenCalledWith(
      'user-access-token'
    )
  })

  test('Should offer each year as a radio, the first with the field id', async () => {
    const { viewModel } = await changeFinancialYearPage(inputs)

    expect(viewModel).toEqual({
      pageTitle: 'Which financial year do you want to manage?',
      heading: 'Which financial year do you want to manage?',
      errorMessage: undefined,
      years: [
        { id: 'RelativeYear', value: 2026, text: '2026 to 2027' },
        { id: 'RelativeYear-2025', value: 2025, text: '2025 to 2026' }
      ]
    })
  })

  test('Should offer the year the date is in, by the starting month', async () => {
    const { viewModel } = await changeFinancialYearPage({
      ...inputs,
      now: new Date('2026-03-31T23:59:59Z')
    })

    expect(viewModel.years.map(({ value }) => value)).toEqual([2025])
  })
})

describe('#setFinancialYear', () => {
  test.each(['2025', '2026'])(
    'Should keep the chosen year %s and go to the home page',
    async (relativeYear) => {
      const result = await setFinancialYear({
        ...inputs,
        form: { RelativeYear: relativeYear }
      })

      expect(result).toEqual({
        session: { relativeYear: Number(relativeYear) },
        redirect: '/'
      })
    }
  )

  test.each([
    { case: 'no year', form: {} },
    { case: 'no form', form: null },
    { case: 'an empty year', form: { RelativeYear: '' } },
    { case: 'a year not offered', form: { RelativeYear: '2024' } },
    { case: 'a year after the current one', form: { RelativeYear: '2027' } },
    { case: 'a year that is not a number', form: { RelativeYear: 'abc' } }
  ])('Should ask the user to choose a year for $case', async ({ form }) => {
    const { viewModel, session } = await setFinancialYear({
      ...inputs,
      form
    })

    expect(session).toBeUndefined()
    expect(viewModel.pageTitle).toBe(
      'Error: Which financial year do you want to manage?'
    )
    expect(viewModel.errorMessage).toBe(
      'Select the financial year you want to manage'
    )
    expect(viewModel.years).toHaveLength(2)
  })
})
