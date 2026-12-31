import { generateKeyPairSync, sign } from 'node:crypto'

/**
 * A fake Entra ID, for tests. @defra/hapi-auth-oidc calls Entra ID with
 * fetch, so tests answer those calls with fakeEntraIdFetch.
 */
const authority = 'https://login.test/tenant-id' // ENTRA_ID_AUTHORITY in vitest.config.js
const issuer = `${authority}/v2.0`

export const entraIdUrls = {
  discovery: `${issuer}/.well-known/openid-configuration`,
  authorize: `${authority}/oauth2/v2.0/authorize`,
  token: `${authority}/oauth2/v2.0/token`,
  signingKeys: `${authority}/discovery/v2.0/keys`
}

export const testUser = {
  oid: 'user-object-id',
  name: 'Jo Bloggs',
  roles: ['SASuperUser']
}

const signingKeyId = 'test-signing-key'
const signingKeys = generateKeyPairSync('rsa', { modulusLength: 2048 })

/**
 * An ID token signed with the fake Entra ID's key, which it publishes at
 * entraIdUrls.signingKeys.
 */
export async function signedIdToken(claims) {
  const signingInput = `${base64url({ alg: 'RS256', typ: 'JWT', kid: signingKeyId })}.${base64url(claims)}`
  const signature = sign(
    'sha256',
    Buffer.from(signingInput),
    signingKeys.privateKey
  )
  return `${signingInput}.${signature.toString('base64url')}`
}

/**
 * An unsigned JWT, for access tokens, which only the API checks.
 */
export function fakeJwt(payload) {
  return `${base64url({ alg: 'RS256', typ: 'JWT' })}.${base64url(payload)}.signature`
}

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function nowInSeconds() {
  return Math.floor(Date.now() / 1000)
}

/**
 * @param {object} [options]
 * @param {string} [options.name] - the access token's name, to tell tokens apart
 * @param {number} [options.expiresIn] - seconds until the access token expires
 */
export function fakeAccessToken({ name = 'user', expiresIn = 3600 } = {}) {
  return fakeJwt({ name, exp: nowInSeconds() + expiresIn })
}

function discoveryResponse() {
  return Response.json({
    issuer,
    authorization_endpoint: entraIdUrls.authorize,
    token_endpoint: entraIdUrls.token,
    jwks_uri: entraIdUrls.signingKeys,
    response_types_supported: ['code'],
    // Like Entra ID, doesn't list code_challenge_methods_supported, so
    // @defra/hapi-auth-oidc sends a nonce as well as using PKCE
    id_token_signing_alg_values_supported: ['RS256']
  })
}

function signingKeysResponse() {
  const publicKey = signingKeys.publicKey.export({ format: 'jwk' })
  return Response.json({
    keys: [{ ...publicKey, kid: signingKeyId, alg: 'RS256', use: 'sig' }]
  })
}

/**
 * @param {object} claims - the ID token's claims, replacing the defaults
 * @param {(claims: object) => Promise<string>} sign - how the ID token is signed
 */
async function tokenResponse({ accessToken, refreshToken, claims, sign }) {
  const now = nowInSeconds()

  return Response.json({
    token_type: 'Bearer',
    expires_in: 3600,
    access_token: accessToken,
    refresh_token: refreshToken,
    id_token: await sign({
      iss: issuer,
      aud: 'frontend-client-id', // ENTRA_ID_CLIENT_ID in vitest.config.js
      sub: 'user-subject',
      iat: now,
      exp: now + 3600,
      ...testUser,
      ...claims
    })
  })
}

/**
 * Answers fetch calls to Entra ID's discovery and token endpoints.
 * @param {object} [options]
 * @param {string} [options.accessToken]
 * @param {string} [options.refreshToken]
 * @param {object} [options.claims] - extra ID token claims, or replacements for testUser's
 * @param {(claims: object) => Promise<string>} [options.signIdToken] - sign the ID token another way
 * @param {Response} [options.tokenError] - send this from the token endpoint instead
 */
export function fakeEntraIdFetch({
  accessToken = fakeAccessToken(),
  refreshToken = 'user-refresh-token',
  claims = {},
  signIdToken = signedIdToken,
  tokenError
} = {}) {
  return async (url) => {
    const href = String(url)

    if (href === entraIdUrls.discovery) {
      return discoveryResponse()
    }

    if (href === entraIdUrls.token) {
      return (
        tokenError ??
        tokenResponse({ accessToken, refreshToken, claims, sign: signIdToken })
      )
    }

    if (href === entraIdUrls.signingKeys) {
      return signingKeysResponse()
    }

    throw new Error(`Fake Entra ID doesn't handle ${href}`)
  }
}
