const validationProblemType = 'https://tools.ietf.org/html/rfc9110'

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function typeOf(problem) {
  const type = Object.entries(problem).find(
    ([name, value]) =>
      name.toLowerCase() === 'type' && typeof value === 'string'
  )
  return type?.[1] ?? ''
}

function errorsOf(problem) {
  const errors = Object.entries(problem).find(
    ([name]) => name.toLowerCase() === 'errors'
  )?.[1]
  return errors && typeof errors === 'object' ? errors : {}
}

/**
 * The Calculator API answers a rejected upload with a mix of error shapes.
 * Only its validation problems (RFC 9110 problem details) list messages the
 * user can act on.
 * @param {string | undefined} body - the API's answer
 * @returns every message in the validation problem, in order, or null when
 * the answer isn't one
 */
export function validationMessages(body) {
  const problem = typeof body === 'string' ? parseJson(body) : undefined

  if (
    !problem ||
    typeof problem !== 'object' ||
    Array.isArray(problem) ||
    !typeOf(problem).toLowerCase().startsWith(validationProblemType)
  ) {
    return null
  }

  return Object.values(errorsOf(problem)).flat()
}
