import { hapiAuthOidcPlugin } from '@defra/hapi-auth-oidc'
import { enableNonRepudiationChecks } from 'openid-client'

import { config } from '#/config/config.js'
import {
  auditAccessDenied,
  auditSignOut,
  signOutReasons
} from '#/server/auth/audit.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import {
  accessDeniedUrl,
  authPaths,
  entraIdAuthProvider,
  entraIdCredentialType,
  entraIdDiscoveryUri,
  entraIdScopes,
  getUserSession,
  hasRequiredRole,
  hasRoles,
  isEntraIdConfigured,
  isSafeReturnUrl,
  missingEntraIdSettings,
  updateUserSession
} from '#/server/auth/entra-id.js'

const REFRESH_BEFORE_EXPIRY_MS = 5 * 60 * 1000

const publicPaths = new Set([
  '/health',
  '/favicon.ico',
  authPaths.signIn,
  authPaths.callback,
  authPaths.signedOut,
  authPaths.accessDenied
])

// A user without the role can still sign out
const pathsForAnyRole = new Set([authPaths.signOut])

function isPublicPath(path) {
  const assetPath = config.get('assetPath')
  return publicPaths.has(path) || path.startsWith(`${assetPath}/`)
}

function requestedUrl(request) {
  return `${request.path}${request.url.search}`
}

/**
 * The page the form was on, from the browser's Referer, when it's this
 * site's. The address a form posts to can't be opened after sign in.
 */
function formPageUrl(request) {
  try {
    const referrer = new URL(request.headers.referer)
    return referrer.host === request.info.host
      ? `${referrer.pathname}${referrer.search}`
      : null
  } catch {
    return null
  }
}

/**
 * Where to send the user after they sign in: the page they asked for, or
 * for a form they posted, the page it was on
 */
function returnUrlAfterSignIn(request) {
  return ['get', 'head'].includes(request.method)
    ? requestedUrl(request)
    : formPageUrl(request)
}

function redirectToSignIn(request, h) {
  const returnUrl = returnUrlAfterSignIn(request)
  if (isSafeReturnUrl(returnUrl)) {
    request.yar.set(sessionKeys.authReturnUrl, returnUrl)
  }

  return h.redirect(authPaths.signIn).takeover()
}

/**
 * Every page needs a signed-in user with the required role. Refreshes the
 * user's access token shortly before it expires, so controllers can always
 * use it.
 */
async function requireSignedInUser(request, h) {
  if (isPublicPath(request.path)) {
    return h.continue
  }

  const session = getUserSession(request)
  if (!session) {
    return redirectToSignIn(request, h)
  }

  if (!hasRoles(session)) {
    request.yar.reset()
    return redirectToSignIn(request, h)
  }

  try {
    const { token, refreshed } = await request.ensureValidToken(session)
    if (refreshed) {
      request.yar.set(sessionKeys.user, updateUserSession(session, token))
    }
  } catch (error) {
    request.logger.warn(error, 'Signing user out, token refresh failed')
    auditSignOut(session, signOutReasons.tokenRefreshFailed)
    request.yar.reset()
    return redirectToSignIn(request, h)
  }

  if (!pathsForAnyRole.has(request.path) && !hasRequiredRole(session)) {
    auditAccessDenied(session)
    return h.redirect(accessDeniedUrl(requestedUrl(request))).takeover()
  }

  return h.continue
}

/**
 * Signs users in with Entra ID using CDP's @defra/hapi-auth-oidc, and requires
 * a signed-in user with the required role on every page except those in
 * publicPaths.
 *
 * It makes every request to Entra ID with fetch, so on CDP they go through the
 * proxy (NODE_USE_ENV_PROXY).
 */
export const auth = {
  plugin: {
    name: 'auth',
    async register(server) {
      server.ext('onPreAuth', requireSignedInUser)

      if (!isEntraIdConfigured()) {
        server.logger.warn(
          `Entra ID is not configured, sign-in will not work until these are set: ${missingEntraIdSettings().join(', ')}`
        )
        return
      }

      // A client secret set on CDP by mistake would replace the federated credential
      server.logger.info(
        `Signing in to Entra ID with a ${entraIdCredentialType()}`
      )

      await server.register({
        plugin: hapiAuthOidcPlugin,
        options: {
          oidc: {
            discoveryUri: entraIdDiscoveryUri(),
            clientId: config.get('entraId.clientId'),
            authProvider: entraIdAuthProvider(),
            scope: entraIdScopes().join(' '),
            loginCallbackUri: authPaths.callback,
            // Entra ID redirects back with a GET, which sends the Lax state cookie
            responseMode: 'query',
            externalBaseUrl: config.get('appBaseUrl'),
            earlyRefreshMs: REFRESH_BEFORE_EXPIRY_MS,
            discoveryRequestOptions: {
              // Checks the ID token's signature, as its roles decide access
              execute: [enableNonRepudiationChecks],
              // In seconds, for every request to Entra ID
              timeout: Math.ceil(config.get('outboundRequestTimeout') / 1000)
            }
          },
          cookieOptions: {
            password: config.get('session.cookie.password'),
            isSecure: config.get('session.cookie.secure'),
            isSameSite: 'Lax'
          }
        }
      })
    }
  }
}
