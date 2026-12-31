/**
 * @returns a default parameter as the API client gives it
 */
export function defaultParameter(fields) {
  return {
    id: 1,
    relativeYear: 2026,
    effectiveFrom: new Date(Date.UTC(2026, 10, 26, 16, 18)),
    effectiveTo: null,
    createdBy: 'Test User',
    createdAt: new Date(Date.UTC(2026, 10, 26, 16, 18)),
    defaultParameterSettingMasterId: 7,
    parameterUniqueRef: 'COMC-AL',
    parameterType: 'Communication costs by material',
    parameterCategory: 'Aluminium',
    parameterValue: '2870.000',
    ...fields
  }
}

function tonnage(ref, material, rag, value) {
  return defaultParameter({
    parameterUniqueRef: `${ref}-${rag}`,
    parameterType: 'Late reporting tonnage',
    parameterCategory: `${material}-${rag}`,
    parameterValue: value
  })
}

/**
 * A year's parameters, with one or two of each type
 */
export function defaultParameterSet() {
  return [
    defaultParameter(),
    defaultParameter({
      parameterUniqueRef: 'COMC-GL',
      parameterCategory: 'Glass',
      parameterValue: '-1.000'
    }),
    defaultParameter({
      parameterUniqueRef: 'COMC-ENG',
      parameterType: 'Communication costs by country',
      parameterCategory: 'England',
      parameterValue: '1234567.890'
    }),
    defaultParameter({
      parameterUniqueRef: 'SAOC-ENG',
      parameterType: 'Scheme administrator operating costs',
      parameterCategory: 'England',
      parameterValue: '1.005'
    }),
    defaultParameter({
      parameterUniqueRef: 'LAPC-ENG',
      parameterType: 'Local authority data preparation costs',
      parameterCategory: 'England',
      parameterValue: '0.000'
    }),
    defaultParameter({
      parameterUniqueRef: 'SCSC-ENG',
      parameterType: 'Scheme setup costs',
      parameterCategory: 'England',
      parameterValue: '500.000'
    }),
    tonnage('LRET-AL', 'Aluminium', 'R', '496108.000'),
    tonnage('LRET-AL', 'Aluminium', 'A', '696108.000'),
    tonnage('LRET-AL', 'Aluminium', 'G', '996108.000'),
    tonnage('LRET-GL', 'Glass', 'R', '3121191.2'),
    tonnage('LRET-GL', 'Glass', 'A', '9121191.5'),
    tonnage('LRET-GL', 'Glass', 'G', '921191.2'),
    defaultParameter({
      parameterUniqueRef: 'BADEBT-P',
      parameterType: 'Bad debt provision',
      parameterCategory: 'Percentage',
      parameterValue: '6.000'
    }),
    defaultParameter({
      parameterUniqueRef: 'MATT-AI',
      parameterType: 'Materiality threshold',
      parameterCategory: 'Amount Increase',
      parameterValue: '1000.000'
    }),
    defaultParameter({
      parameterUniqueRef: 'MATT-PD',
      parameterType: 'Materiality threshold',
      parameterCategory: 'Percent Decrease',
      parameterValue: '-12.5'
    }),
    defaultParameter({
      parameterUniqueRef: 'TONT-AI',
      parameterType: 'Tonnage change threshold',
      parameterCategory: 'Amount Increase',
      parameterValue: '25.000'
    }),
    defaultParameter({
      parameterUniqueRef: 'RMF-F',
      parameterType: 'Red modulation factor',
      parameterCategory: 'Factor',
      parameterValue: '1.200'
    }),
    defaultParameter({
      parameterUniqueRef: 'COFF-DT',
      parameterType: 'Cut-off date',
      parameterCategory: 'Optional Date',
      parameterValue: 'NA'
    })
  ]
}
