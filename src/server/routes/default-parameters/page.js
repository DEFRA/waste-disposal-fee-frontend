import { readDecimal } from '#/server/common/helpers/decimal.js'
import {
  financialYear,
  selectedRelativeYear
} from '#/server/common/helpers/relative-year.js'

/**
 * The sections of the page, in order, named as the API names each
 * parameter's type
 */
export const parameterTypes = [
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
]

const lateReportingTonnage = 'Late reporting tonnage'
const badDebtProvision = 'Bad debt provision'

/**
 * As .NET, these words are matched with their case.
 * @returns how the value is shown: as a percent, in pounds, or as it is
 */
export function valueFormat({ parameterType, parameterCategory }) {
  if (
    parameterCategory.includes('Percent') ||
    parameterType.includes('percent')
  ) {
    return 'percent'
  }

  if (parameterCategory.includes('Amount') || parameterType.includes('costs')) {
    return 'money'
  }

  return 'text'
}

/**
 * Checks a value is a number before the page shows it, as .NET does, so one
 * that isn't gives the error page rather than breaking the page as it
 * renders (a template renders after hapi's error handling).
 * @returns the value
 */
function numberValue(parameter) {
  readDecimal(parameter.parameterValue)
  return parameter.parameterValue
}

function ragValue(parameters, material, rag) {
  const parameter = parameters.find(({ parameterCategory }) =>
    parameterCategory.endsWith(`-${rag}`)
  )

  if (!parameter) {
    throw new Error(
      `Late reporting tonnage for ${material} has no ${rag} value`
    )
  }

  return { id: parameter.parameterUniqueRef, value: numberValue(parameter) }
}

/**
 * The tonnage parameters' categories are the material, a hyphen and R, A or G.
 * @returns a row for each material, in the order they first come
 */
export function tonnageRows(parameters) {
  const materials = Map.groupBy(parameters, ({ parameterCategory }) =>
    parameterCategory.split('-')[0].trim()
  )

  return [...materials].map(([material, materialParameters]) => ({
    material,
    red: ragValue(materialParameters, material, 'R'),
    amber: ragValue(materialParameters, material, 'A'),
    green: ragValue(materialParameters, material, 'G')
  }))
}

function section(name, parameters) {
  const sectionParameters = parameters.filter(
    ({ parameterType }) => parameterType === name
  )

  if (name === lateReportingTonnage) {
    return { name, tonnageRows: tonnageRows(sectionParameters) }
  }

  return {
    name,
    rows: sectionParameters.map((parameter) => {
      const format = valueFormat(parameter)
      return {
        id: parameter.parameterUniqueRef,
        category: parameter.parameterCategory,
        value:
          format === 'text' ? parameter.parameterValue : numberValue(parameter),
        format
      }
    })
  }
}

/**
 * The year's default parameters, or that they're not set. The API's errors
 * show as not set, as on .NET. The template formats the values.
 */
export async function viewDefaultParametersPage({
  accessToken,
  now,
  calculatorApi,
  relativeYearStartingMonth,
  sessionRelativeYear
}) {
  const relativeYear = selectedRelativeYear({
    sessionRelativeYear,
    now,
    startingMonth: relativeYearStartingMonth
  })
  const parameters = await calculatorApi.getDefaultParameters(
    accessToken,
    relativeYear
  )
  const isSet = parameters?.length > 0

  return {
    viewModel: {
      pageTitle: 'Default calculator parameters',
      financialYear: financialYear(relativeYear),
      isSet,
      lastUpdatedBy: isSet ? parameters[0].createdBy : undefined,
      lastUpdatedAt: isSet ? parameters[0].createdAt : undefined,
      sections: isSet
        ? parameterTypes
            .map((name) => section(name, parameters))
            .filter(
              ({ name, rows }) => name !== badDebtProvision || rows.length > 0
            )
        : []
    }
  }
}
