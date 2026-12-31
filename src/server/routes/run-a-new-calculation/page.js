import { paths } from '#/server/common/constants/paths.js'
import {
  financialYear,
  selectedRelativeYear
} from '#/server/common/helpers/relative-year.js'

const heading = 'Run the calculator'
const maxNameLength = 100

// Run names are used in file names, and the API reads % and _ in a name
// search as wildcards
const allowedName = /^[A-Za-z0-9 ]+$/

export const nameMessages = {
  empty: 'Enter a name for this calculation',
  tooLong: `Calculation name must contain no more than ${maxNameLength} characters`,
  notAlphanumeric: 'Calculation name must only contain numbers and letters',
  exists: 'There is already a calculation with this name'
}

// The .NET frontend's name for a user with no name
const unknownUser = 'Unknown User'

/**
 * Checks the name as the user typed it, in the .NET frontend's order.
 * @returns the first message that applies, or null when the name is fine
 */
export function calculationNameError(name) {
  if (typeof name !== 'string' || name.trim() === '') {
    return nameMessages.empty
  }

  if (name.length > maxNameLength) {
    return nameMessages.tooLong
  }

  return allowedName.test(name) ? null : nameMessages.notAlphanumeric
}

function runCalculatorViewModel(relativeYear, { name, errorMessage } = {}) {
  return {
    pageTitle: errorMessage ? `Error: ${heading}` : heading,
    heading,
    financialYear: financialYear(relativeYear),
    calculationName: name,
    errorMessage
  }
}

/**
 * @returns the view model, with no name entered
 */
export function runCalculatorPage(inputs) {
  return {
    viewModel: runCalculatorViewModel(selectedRelativeYear(inputs))
  }
}

/**
 * Starts a run with the name, trimmed, for the selected year.
 * @returns the run-started page to go to; or the view model, with view
 * 'form' for the name's error or 'unable' when the API refuses the run
 */
export async function runCalculator({
  form,
  accessToken,
  calculatorApi,
  userName,
  ...yearInputs
}) {
  const relativeYear = selectedRelativeYear(yearInputs)
  const name =
    typeof form?.CalculationName === 'string' ? form.CalculationName : undefined
  const formError = (errorMessage) => ({
    view: 'form',
    viewModel: runCalculatorViewModel(relativeYear, { name, errorMessage })
  })

  const nameError = calculationNameError(name)
  if (nameError) {
    return formError(nameError)
  }

  const calculatorRunName = name.trim()
  if (
    await calculatorApi.calculatorRunNameExists(accessToken, calculatorRunName)
  ) {
    return formError(nameMessages.exists)
  }

  const result = await calculatorApi.startCalculatorRun(accessToken, {
    calculatorRunName,
    relativeYear,
    createdBy: userName ?? unknownUser
  })

  if (!result.started) {
    return {
      view: 'unable',
      viewModel: {
        pageTitle: 'Unable to run calculator',
        heading: 'Unable to run calculator',
        message: result.message
      }
    }
  }

  // The name as it was typed, as the .NET frontend shows it
  const query = new URLSearchParams({ calculationName: name })
  return { redirect: `${paths.runCalculatorConfirmation}?${query}` }
}

/**
 * @returns the view model of the page saying the run has started
 */
export function runStartedPage({ calculationName, ...yearInputs }) {
  const heading = 'Your new calculation is running'

  return {
    viewModel: {
      pageTitle: heading,
      heading,
      calculationName:
        typeof calculationName === 'string' ? calculationName : '',
      financialYear: financialYear(selectedRelativeYear(yearInputs))
    }
  }
}
