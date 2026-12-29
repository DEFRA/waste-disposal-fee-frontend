import path from 'node:path'
import { fileURLToPath } from 'node:url'

import Joi from 'joi'

import { paths } from '#/server/common/constants/paths.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'

const folder = path.dirname(fileURLToPath(import.meta.url))

// Strict, so a year sent as text isn't turned into a number
const saveRequestSchema = Joi.object({
  filename: Joi.string().allow('').required(),
  relativeYear: Joi.number().integer().strict().required(),
  parameters: Joi.array()
    .items(
      Joi.object({
        id: Joi.string().allow('').required(),
        value: Joi.string().allow('').required()
      })
    )
    .required()
}).required()

/**
 * Uploading a CSV file of the year's default parameters, through the shared
 * pages in src/server/common/csv-upload.
 */
export const defaultParametersUpload = {
  title: 'Upload new default calculator parameters',
  columns: [
    { name: 'Parameter Unique Ref', key: 'id' },
    { name: 'Parameter Value', key: 'value' }
  ],
  paths: {
    back: paths.viewDefaultParameters,
    page: paths.defaultParametersUploadFile,
    upload: paths.defaultParametersUpload,
    process: paths.defaultParametersProcess,
    errors: paths.defaultParametersUploadErrors,
    template: paths.defaultParametersTemplate,
    confirmation: paths.defaultParametersConfirmation
  },
  template: {
    description:
      "Make sure you're using the latest version of the default parameters spreadsheet template.",
    linkText: 'Download default parameters spreadsheet template',
    file: path.join(folder, 'DefaultParameterTemplate.xlsx'),
    filename: 'DefaultParameterTemplate.xlsx'
  },
  confirmation: {
    title: (financialYear) =>
      `Calculator parameters saved for ${financialYear}`,
    viewLink: paths.viewDefaultParameters,
    viewLinkText: 'View default calculator parameters'
  },
  sessionKey: sessionKeys.defaultParametersUploadErrors,

  /**
   * The template has a row giving its version, which isn't a parameter.
   */
  saveRequest: ({ filename, relativeYear, records }) => ({
    filename,
    relativeYear,
    parameters: records.filter(
      ({ id }) => !id.toLowerCase().includes('upload version')
    )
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
    calculatorApi.saveDefaultParameters(accessToken, request)
}
