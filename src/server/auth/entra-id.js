import { WebIdentityTokenProvider } from '@defra/hapi-auth-oidc'

import { config } from '#/config/config.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'

const WEB_IDENTITY_TOKEN_EARLY_REFRESH_MS = 60 * 1000

export const authPaths = {
  signIn: '/auth/sign-in',
  callback: '/signin-oidc',
  signOut: '/Account/SignOut',
  signedOut: '/Account/SignedOut',
  accessDenied: '/Account/AccessDenied'
}

export const entraIdSettings = {
  authority: 'ENTRA_ID_AUTHORITY',
  clientId: 'ENTRA_ID_CLIENT_ID',
  clientSecret: 'ENTRA_ID_CLIENT_SECRET',
  apiScope: 'ENTRA_ID_API_SCOPE'
}

// On CDP there's no client secret: the app signs in with a token from AWS STS. Locally and in
// the journey tests there's no AWS identity, so a client secret is set instead
function usesFederatedCredential() {
  return config.get('isProduction') && !config.get('entraId.clientSecret')
}

/**
 * @returns how the app proves who it is to Entra ID, for the logs
 */
export function entraIdCredentialType() {
  return usesFederatedCredential() ? 'federated credential' : 'client secret'
}

/**
 * @returns the environment variables still needed to sign users in
 */
export function missingEntraIdSettings() {
  const entraId = config.get('entraId')
  return Object.entries(entraIdSettings)
    .filter(([key]) => key !== 'clientSecret' || !usesFederatedCredential())
    .filter(([key]) => !entraId[key])
    .map(([, envVar]) => envVar)
}

/**
 * How the app proves who it is to Entra ID: on CDP, with a token from AWS STS that the app
 * registration's federated credential trusts, or with a client secret when one is set
 */
export function entraIdAuthProvider() {
  if (usesFederatedCredential()) {
    return new WebIdentityTokenProvider({
      audience: [config.get('entraId.federatedCredentialsAudience')],
      earlyRefreshMs: WEB_IDENTITY_TOKEN_EARLY_REFRESH_MS
    })
  }

  return {
    type: 'client_secret',
    getCredentials: async (_logger) => config.get('entraId.clientSecret')
  }
}

function entraIdAuthority() {
  return config.get('entraId.authority')
}

export function isEntraIdConfigured() {
  return missingEntraIdSettings().length === 0
}

/**
 * @returns Entra ID's origin, e.g. https://login.microsoftonline.com, or null if not configured
 */
export function entraIdOrigin() {
  const authority = entraIdAuthority()
  return authority ? new URL(authority).origin : null
}

/**
 * Where @defra/hapi-auth-oidc finds Entra ID's endpoints and settings
 */
export function entraIdDiscoveryUri() {
  return `${entraIdAuthority()}/v2.0/.well-known/openid-configuration`
}

/**
 * openid/profile give us an ID token with the user's name, offline_access a
 * refresh token, and the API scope an access token the Calculator API accepts.
 */
export function entraIdScopes() {
  return ['openid', 'profile', 'offline_access', config.get('entraId.apiScope')]
}

/**
 * Builds the session from the tokens @defra/hapi-auth-oidc returns after
 * sign-in, and the ID token's verified claims. id is the user's Entra ID
 * object ID, and roles their app roles on this frontend's app registration.
 */
export function createUserSession({ accessToken, refreshToken, claims }) {
  return {
    id: claims.oid,
    name: claims.name ?? claims.preferred_username,
    roles: claims.roles ?? [],
    accessToken,
    refreshToken
  }
}

export function hasRequiredRole(session) {
  return session.roles.includes(config.get('entraId.requiredRole'))
}

/**
 * A session without roles can't be checked, so its user signs in again.
 */
export function hasRoles(session) {
  return Array.isArray(session.roles)
}

/**
 * The access denied page's URL names the page the user asked for, as the
 * .NET frontend's does, though the page doesn't use it.
 */
export function accessDeniedUrl(returnUrl) {
  return `${authPaths.accessDenied}?ReturnUrl=${encodeURIComponent(returnUrl)}`
}

/**
 * Entra ID may not send a new refresh token, so keep the old one.
 */
export function updateUserSession(session, token) {
  return {
    ...session,
    accessToken: token.accessToken,
    refreshToken: token.refreshToken ?? session.refreshToken
  }
}

/**
 * yar only loads the session on routes that exist, so there's none on 404 pages.
 */
export function getUserSession(request) {
  return request?.yar?.id ? request.yar.get(sessionKeys.user) : undefined
}

export function isSafeReturnUrl(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')
}

export function signOutUrl() {
  const url = new URL(`${entraIdAuthority()}/oauth2/v2.0/logout`)
  url.searchParams.set(
    'post_logout_redirect_uri',
    `${config.get('appBaseUrl')}${authPaths.signedOut}`
  )
  return url.href
}
