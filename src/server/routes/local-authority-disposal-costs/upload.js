import path from 'node:path'
import { fileURLToPath } from 'node:url'

import Joi from 'joi'

import { paths } from '#/server/common/constants/paths.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { CsvValueError } from '#/server/common/csv-upload/read-csv.js'
import { readTotalCost } from './total-cost.js'

const folder = path.dirname(fileURLToPath(import.meta.url))

/**
 * As .NET, a blank material or nation is named "unknown" in the message.
 */
function nameOrUnknown(text) {
  return text?.trim() ? text : 'unknown'
}

function totalCost(text, { country, material }) {
  const cost = readTotalCost(text)

  if (cost === undefined) {
    throw new CsvValueError(
      `The total cost for ${nameOrUnknown(material)} in ${nameOrUnknown(country)} is invalid. The cost can only contain the numbers, commas and decimal points.`
    )
  }

  return cost
}

// Strict, so a year sent as text isn't turned into a number
const saveRequestSchema = Joi.object({
  filename: Joi.string().allow('').required(),
  relativeYear: Joi.number().integer().strict().required(),
  values: Joi.array()
    .items(
      Joi.object({
        country: Joi.string().allow('').required(),
        material: Joi.string().allow('').required(),
        totalCost: Joi.string()
          .pattern(/^-?\d+(\.\d+)?$/)
          .required()
      })
    )
    .required()
}).required()

/**
 * Uploading a CSV file of the year's local authority disposal costs, through
 * the shared pages in src/server/common/csv-upload.
 */
export const localAuthorityDisposalCostsUpload = {
  title: 'Upload new local authority costs',
  columns: [
    { name: 'country', key: 'country' },
    { name: 'material', key: 'material' },
    { name: 'total_cost', key: 'totalCost', read: totalCost }
  ],
  paths: {
    back: paths.viewLocalAuthorityDisposalCosts,
    page: paths.localAuthorityUploadFile,
    upload: paths.localAuthorityUpload,
    process: paths.localAuthorityProcess,
    errors: paths.localAuthorityUploadErrors,
    template: paths.localAuthorityTemplate,
    confirmation: paths.localAuthorityConfirmation
  },
  template: {
    description:
      "Make sure you're using the latest version of the local authority costs spreadsheet template.",
    linkText: 'Download default local authority costs template',
    file: path.join(folder, 'LapcapParameterTemplate.xlsx'),
    filename: 'LapcapParameterTemplate.xlsx'
  },
  confirmation: {
    title: (financialYear) =>
      `Calculator local authority disposal costs saved for ${financialYear}`,
    viewLink: paths.viewLocalAuthorityDisposalCosts,
    viewLinkText: 'View Local authority disposal costs'
  },
  sessionKey: sessionKeys.localAuthorityUploadErrors,

  saveRequest: ({ filename, relativeYear, records }) => ({
    filename,
    relativeYear,
    values: records
  }),

  /**
   * The uploading page sends back what saveRequest made. As .NET, only a body
   * of that shape is sent on, and only its known fields.
   * @returns the request to save, or undefined
   */
  readSaveRequest(body) {
    const { error, value } = saveRequestSchema.validate(body, {
      stripUnknown: true
    })
    return error ? undefined : value
  },

  save: (calculatorApi, accessToken, request) =>
    calculatorApi.saveLocalAuthorityDisposalCosts(accessToken, request)
}
