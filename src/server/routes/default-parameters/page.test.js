import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  defaultParameter,
  defaultParameterSet
} from '#/test-helpers/default-parameters.js'
import {
  parameterTypes,
  tonnageRows,
  valueFormat,
  viewDefaultParametersPage
} from './page.js'

describe('#valueFormat', () => {
  test.each([
    [
      'a percent category',
      'Materiality threshold',
      'Percent Decrease',
      'percent'
    ],
    ['a percent type', 'Bad debt percent', 'Percentage', 'percent'],
    ['an amount category', 'Materiality threshold', 'Amount Increase', 'money'],
    ['a costs type', 'Scheme setup costs', 'England', 'money'],
    ['anything else', 'Red modulation factor', 'Modulation Factor', 'text'],
    [
      '"percent" in another case',
      'Materiality threshold',
      'percent decrease',
      'text'
    ],
    ['"Costs" in another case', 'Scheme setup Costs', 'England', 'text']
  ])(
    'Should show %s as %s',
    (_case, parameterType, parameterCategory, expected) => {
      expect(valueFormat({ parameterType, parameterCategory })).toBe(expected)
    }
  )
})

describe('#tonnageRows', () => {
  function tonnage(ref, parameterCategory, parameterValue = '1') {
    return defaultParameter({
      parameterUniqueRef: ref,
      parameterType: 'Late reporting tonnage',
      parameterCategory,
      parameterValue
    })
  }

  test('Should give a row for each material, in the order they first come', () => {
    const rows = tonnageRows([
      tonnage('LRET-GL-R', 'Glass-R', '3'),
      tonnage('LRET-AL-G', 'Aluminium-G', '2'),
      tonnage('LRET-GL', 'Glass-A', '4'),
      tonnage('LRET-AL-R', 'Aluminium -R', '1'),
      tonnage('LRET-GL-G', 'Glass-G', '5'),
      tonnage('LRET-AL', 'Aluminium-A', '6')
    ])

    expect(rows).toEqual([
      {
        material: 'Glass',
        red: { id: 'LRET-GL-R', value: '3' },
        amber: { id: 'LRET-GL', value: '4' },
        green: { id: 'LRET-GL-G', value: '5' }
      },
      {
        material: 'Aluminium',
        red: { id: 'LRET-AL-R', value: '1' },
        amber: { id: 'LRET-AL', value: '6' },
        green: { id: 'LRET-AL-G', value: '2' }
      }
    ])
  })

  test('Should refuse a material without all of R, A and G', () => {
    expect(() =>
      tonnageRows([
        tonnage('LRET-WD-R', 'Wood-R'),
        tonnage('LRET-WD-G', 'Wood-G')
      ])
    ).toThrow('Late reporting tonnage for Wood has no A value')
  })

  test('Should refuse a value that is not a number', () => {
    expect(() =>
      tonnageRows([
        tonnage('LRET-WD-R', 'Wood-R', 'lots'),
        tonnage('LRET-WD', 'Wood-A'),
        tonnage('LRET-WD-G', 'Wood-G')
      ])
    ).toThrow('"lots" is not a decimal number')
  })
})

describe('#viewDefaultParametersPage', () => {
  const now = new Date('2026-10-01T12:00:00Z')
  let calculatorApi

  beforeEach(() => {
    calculatorApi = stubCalculatorApi()
    calculatorApi.getDefaultParameters.mockResolvedValue(defaultParameterSet())
  })

  function viewPage(fields = {}) {
    return viewDefaultParametersPage({
      accessToken: 'user-token',
      now,
      calculatorApi,
      relativeYearStartingMonth: 4,
      sessionRelativeYear: undefined,
      ...fields
    })
  }

  test("Should ask for the current year's parameters", async () => {
    await viewPage()

    expect(calculatorApi.getDefaultParameters).toHaveBeenCalledWith(
      expect.anything(),
      2026
    )
  })

  test('Should use the year in the session', async () => {
    const { viewModel } = await viewPage({ sessionRelativeYear: 2025 })

    expect(calculatorApi.getDefaultParameters).toHaveBeenCalledWith(
      expect.anything(),
      2025
    )
    expect(viewModel.financialYear).toBe('2025 to 2026')
  })

  test('Should say who last updated them and when, from the first parameter', async () => {
    const createdAt = new Date('2026-07-01T09:05:00Z')
    calculatorApi.getDefaultParameters.mockResolvedValue([
      defaultParameter({ createdBy: 'First User', createdAt }),
      defaultParameter({ createdBy: 'Second User' })
    ])

    const { viewModel } = await viewPage()

    expect(viewModel).toMatchObject({
      isSet: true,
      lastUpdatedBy: 'First User',
      lastUpdatedAt: createdAt
    })
  })

  test('Should have a section for every type, in order, with rows in the order the API gives', async () => {
    const { viewModel } = await viewPage()

    expect(viewModel.sections.map(({ name }) => name)).toEqual(parameterTypes)
    expect(viewModel.sections[0].rows).toEqual([
      {
        id: 'COMC-AL',
        category: 'Aluminium',
        value: '2870.000',
        format: 'money'
      },
      { id: 'COMC-GL', category: 'Glass', value: '-1.000', format: 'money' }
    ])
  })

  test('Should keep a section with no parameters, as .NET does', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([defaultParameter()])

    const { viewModel } = await viewPage()

    expect(
      viewModel.sections.find(({ name }) => name === 'Scheme setup costs').rows
    ).toEqual([])
  })

  test('Should leave out bad debt provision when there is none', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([defaultParameter()])

    const { viewModel } = await viewPage()

    expect(viewModel.sections.map(({ name }) => name)).not.toContain(
      'Bad debt provision'
    )
  })

  test.each([
    ['an empty list', []],
    ['nothing, as for an API error', null]
  ])(
    'Should say they are not set when the API gives %s',
    async (_case, parameters) => {
      calculatorApi.getDefaultParameters.mockResolvedValue(parameters)

      const { viewModel } = await viewPage()

      expect(viewModel).toMatchObject({ isSet: false, sections: [] })
    }
  )

  test('Should refuse a money or percent value that is not a number', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([
      defaultParameter({ parameterValue: 'lots' })
    ])

    await expect(viewPage()).rejects.toThrow('"lots" is not a decimal number')
  })

  test('Should show any other value as it is', async () => {
    calculatorApi.getDefaultParameters.mockResolvedValue([
      defaultParameter({
        parameterType: 'Cut-off date',
        parameterCategory: 'Optional Date',
        parameterValue: 'NA'
      })
    ])

    const { viewModel } = await viewPage()

    expect(viewModel.sections.at(-1).rows[0]).toMatchObject({
      value: 'NA',
      format: 'text'
    })
  })
})
