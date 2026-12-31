import Joi from 'joi'

import { notFound } from '#/server/common/helpers/errors.js'

const int32 = { min: -2147483648, max: 2147483647 }

/**
 * @returns the run ID from a form, or null unless it's a whole number from 1
 */
export function parseFormRunId(value) {
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value.trim())) {
    return null
  }

  const runId = Number(value.trim())
  return runId >= 1 && runId <= int32.max ? runId : null
}

/**
 * Route options for a path whose {runId} must be a whole number, as the
 * .NET frontend's {runId:int} routes are: anything else isn't found
 */
export const runIdParams = {
  validate: {
    params: Joi.object({
      runId: Joi.string()
        .pattern(/^-?\d{1,10}$/)
        .custom((value, helpers) => {
          const runId = Number(value)
          return runId >= int32.min && runId <= int32.max
            ? runId
            : helpers.error('any.invalid')
        })
        .required()
    }),
    failAction: notFound
  }
}
