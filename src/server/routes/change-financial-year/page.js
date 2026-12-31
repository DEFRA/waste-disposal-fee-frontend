import Joi from 'joi'

import { paths } from '#/server/common/constants/paths.js'
import {
  currentRelativeYear,
  financialYear
} from '#/server/common/helpers/relative-year.js'

const heading = 'Which financial year do you want to manage?'
const notSelectedMessage = 'Select the financial year you want to manage'

/**
 * The years the API has, and the current one, without years after it.
 * @returns the relative years, newest first
 */
export function offeredRelativeYears(apiRelativeYears, currentYear) {
  return [...new Set([...apiRelativeYears, currentYear])]
    .filter((relativeYear) => relativeYear <= currentYear)
    .sort((a, b) => b - a)
}

/**
 * The first radio has the field's own id, so the error summary links to it.
 */
function radioId(relativeYear, index) {
  return index === 0 ? 'RelativeYear' : `RelativeYear-${relativeYear}`
}

function changeFinancialYearViewModel(relativeYears, hasError) {
  return {
    pageTitle: hasError ? `Error: ${heading}` : heading,
    heading,
    errorMessage: hasError ? notSelectedMessage : undefined,
    years: relativeYears.map((relativeYear, index) => ({
      id: radioId(relativeYear, index),
      value: relativeYear,
      text: financialYear(relativeYear)
    }))
  }
}

async function findOfferedRelativeYears({
  accessToken,
  calculatorApi,
  now,
  relativeYearStartingMonth
}) {
  return offeredRelativeYears(
    await calculatorApi.getRelativeYears(accessToken),
    currentRelativeYear(now, relativeYearStartingMonth)
  )
}

/**
 * @returns the view model, with no year chosen
 */
export async function changeFinancialYearPage(inputs) {
  const relativeYears = await findOfferedRelativeYears(inputs)
  return { viewModel: changeFinancialYearViewModel(relativeYears, false) }
}

/**
 * A year that isn't offered, including one from a changed form, gets the same
 * message as choosing none.
 * @returns the chosen year to keep in the session and the home page to go
 * to, or the view model with the error
 */
export async function setFinancialYear({ form, ...inputs }) {
  const relativeYears = await findOfferedRelativeYears(inputs)
  const { error, value } = Joi.number()
    .integer()
    .valid(...relativeYears)
    .required()
    .validate(form?.RelativeYear)

  if (error) {
    return { viewModel: changeFinancialYearViewModel(relativeYears, true) }
  }

  return { session: { relativeYear: value }, redirect: paths.home }
}
