import { withTraceId } from '@defra/hapi-tracing'

import { config } from '#/config/config.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'

const logger = createLogger()

function apiUrl(path, query = {}) {
  const url = new URL(path, config.get('calculatorApi.baseUrl'))

  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(name, String(value))
    }
  }

  return url
}

/**
 * Gives up on the API before CDP's load balancer does, so the user sees our
 * error page rather than the platform's.
 */
function timeoutSignal() {
  return AbortSignal.timeout(config.get('outboundRequestTimeout'))
}

/**
 * fetch only says "fetch failed" when it can't connect, the reason
 * (e.g. ECONNREFUSED, DEPTH_ZERO_SELF_SIGNED_CERT) is in its cause.
 */
function describeFetchError(error) {
  if (error.name === 'TimeoutError') {
    return `no response within ${config.get('outboundRequestTimeout')} ms`
  }

  const cause = error.cause?.code ?? error.cause?.message
  return cause ? `${error.message}: ${cause}` : error.message
}

/**
 * Passes on CDP's request ID (x-cdp-request-id), so a request can be traced
 * from this frontend into the API's logs.
 */
function tracingHeaders(headers = {}) {
  return withTraceId(config.get('tracing.header'), headers)
}

async function fetchApi(url, options) {
  try {
    return await fetch(url, { ...options, signal: timeoutSignal() })
  } catch (error) {
    throw new Error(
      `Calculator API ${url.pathname} could not be reached (${describeFetchError(error)})`,
      { cause: error }
    )
  }
}

/**
 * Calls the Calculator API as the signed-in user. The API records who made
 * each change from the user's access token.
 */
function getResponse(url, accessToken) {
  return fetchApi(url, {
    headers: tracingHeaders({
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`
    })
  })
}

/**
 * @returns the API's answer, or null when it answers with an error status.
 * The pages show that as no data rather than an error, so it is only logged.
 * A failure to reach the API still throws.
 */
async function getJson(path, accessToken, query) {
  const url = apiUrl(path, query)
  const response = await getResponse(url, accessToken)

  if (!response.ok) {
    logger.error(
      `Calculator API GET ${url.pathname} failed (${response.status} ${response.statusText})`
    )
    return null
  }

  return response.json()
}

/**
 * @returns whether the API has a non-empty list at path
 */
async function hasList(path, accessToken) {
  const list = await getJson(path, accessToken)
  return (list?.length ?? 0) > 0
}

/**
 * The API leaves the offset off some timestamps, such as a run's createdAt.
 * They're UTC, and without an offset JavaScript would read them as local time.
 */
function parseUtcTimestamp(timestamp) {
  const hasOffset = /(Z|[+-]\d{2}:\d{2})$/.test(timestamp)
  return new Date(hasOffset ? timestamp : `${timestamp}Z`)
}

/**
 * @returns one page of the year's runs, without deleted runs, sorted
 * 'Newest' or 'Oldest' first by when they were created. An error status gives
 * an empty page.
 */
export async function getCalculatorRuns(
  accessToken,
  { relativeYear, pageNumber, pageSize, sort }
) {
  const page = await getJson('v1/calculatorRuns', accessToken, {
    relativeYear,
    pageNumber,
    pageSize,
    sort
  })

  if (!page) {
    return { records: [], totalRecords: 0, pageNumber, pageSize }
  }

  return {
    ...page,
    records: page.records.map((run) => ({
      ...run,
      createdAt: parseUtcTimestamp(run.createdAt)
    }))
  }
}

/**
 * @returns whether the year has active default parameters
 */
export function hasDefaultParameters(accessToken, relativeYear) {
  return hasList(`v1/defaultParameterSetting/${relativeYear}`, accessToken)
}

/**
 * @returns the year's active default parameters, with createdAt as a Date,
 * or null when they're not set or the API answers with an error status
 */
export async function getDefaultParameters(accessToken, relativeYear) {
  const parameters = await getJson(
    `v1/defaultParameterSetting/${relativeYear}`,
    accessToken
  )

  return (
    parameters?.map((parameter) => ({
      ...parameter,
      createdAt: parseUtcTimestamp(parameter.createdAt)
    })) ?? null
  )
}

/**
 * Saves a new set for the year at path, replacing the active set.
 * @returns { saved: true }, or { saved: false, body } with the API's answer
 * to show its validation errors
 */
async function putSet(path, accessToken, body) {
  const url = apiUrl(path)
  const response = await fetchApi(url, {
    method: 'PUT',
    headers: tracingHeaders({
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    }),
    body: JSON.stringify(body)
  })

  if (response.ok) {
    return { saved: true }
  }

  logger.error(
    `Calculator API PUT ${url.pathname} failed (${response.status} ${response.statusText})`
  )
  return { saved: false, body: await response.text() }
}

/**
 * Saves a new set of default parameters for the year, replacing the active
 * set: { filename, relativeYear, parameters: [{ id, value }] }
 * @returns { saved: true }, or { saved: false, body } with the API's answer
 */
export function saveDefaultParameters(accessToken, request) {
  return putSet('v1/defaultParameterSetting', accessToken, request)
}

/**
 * @returns the year's active local authority disposal costs, in the order
 * they were saved, with createdAt as a Date, or null when there are none or
 * the API answers with an error status
 */
export async function getLocalAuthorityDisposalCosts(
  accessToken,
  relativeYear
) {
  const costs = await getJson(`v1/lapcapData/${relativeYear}`, accessToken)

  return (
    costs?.map((cost) => ({
      ...cost,
      createdAt: parseUtcTimestamp(cost.createdAt)
    })) ?? null
  )
}

/**
 * Saves a new set of local authority disposal costs for the year, replacing
 * the active set: { filename, relativeYear, values: [{ country, material,
 * totalCost }] }, with each totalCost a decimal number in text. It's sent as
 * a JSON number with exactly those digits. The .NET frontend's page passes
 * each cost through a JavaScript number first, so it drops trailing zeros
 * and digits past a double's precision; the API stores 3 decimal places, so
 * the costs it accepts are saved the same.
 * @returns { saved: true }, or { saved: false, body } with the API's answer
 */
export function saveLocalAuthorityDisposalCosts(accessToken, request) {
  return putSet('v1/lapcapData', accessToken, {
    ...request,
    values: request.values.map((value) => ({
      ...value,
      totalCost: JSON.rawJSON(value.totalCost)
    }))
  })
}

/**
 * @returns whether the year has active disposal costs
 */
export function hasLocalAuthorityDisposalCosts(accessToken, relativeYear) {
  return hasList(`v1/lapcapData/${relativeYear}`, accessToken)
}

/**
 * @returns the relative years the API lists, or none when it answers with an
 * error status, as the .NET frontend does
 */
export async function getRelativeYears(accessToken) {
  return (await getJson('v1/RelativeYears', accessToken)) ?? []
}

export const calculatorApi = {
  getCalculatorRuns,
  getRelativeYears,
  getDefaultParameters,
  getLocalAuthorityDisposalCosts,
  hasDefaultParameters,
  hasLocalAuthorityDisposalCosts,
  saveDefaultParameters,
  saveLocalAuthorityDisposalCosts
}
