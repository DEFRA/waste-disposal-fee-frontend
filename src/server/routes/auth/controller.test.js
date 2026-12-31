import { audit } from '@defra/cdp-auditing'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import {
  entraIdUrls,
  fakeAccessToken,
  fakeEntraIdFetch,
  fakeJwt
} from '#/test-helpers/fake-entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

vi.mock('@defra/cdp-auditing')

function tokenRequests(fetchSpy) {
  return fetchSpy.mock.calls
    .filter(([url]) => String(url) === entraIdUrls.token)
    .map(([, request]) => Object.fromEntries(request.body))
}

describe('#auth', () => {
  let server
  const fetchSpy = vi.spyOn(global, 'fetch')
  const calculatorApi = stubCalculatorApi()

  // Entra ID settings come from the env in vitest.config.js
  beforeAll(async () => {
    server = await createServer({ calculatorApi })
    await server.initialize()
  })

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockImplementation(fakeEntraIdFetch())
  })

  afterAll(async () => {
    fetchSpy.mockRestore()
    await server.stop({ timeout: 0 })
  })

  test('Should send a user who is not signed in to sign in', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/'
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/sign-in')
    expect(calculatorApi.getCalculatorRuns).not.toHaveBeenCalled()
  })

  test('Should send a form posted by a user who is not signed in to sign in', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'POST',
      url: '/ChangeFinancialYear',
      payload: { RelativeYear: '2026' }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/sign-in')
    expect(calculatorApi.getRelativeYears).not.toHaveBeenCalled()
  })

  test('Should not need sign in for the health check', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/health'
    })

    expect(statusCode).toBe(statusCodes.ok)
  })

  test('Should redirect to Entra ID with PKCE and the API scope', async () => {
    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/auth/sign-in'
    })

    expect(statusCode).toBe(statusCodes.redirect)

    const location = new URL(headers.location)
    expect(`${location.origin}${location.pathname}`).toBe(entraIdUrls.authorize)
    expect(location.searchParams.get('client_id')).toBe('frontend-client-id')
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/signin-oidc'
    )
    expect(location.searchParams.get('scope')).toBe(
      'openid profile offline_access api://calculator-api/.default'
    )
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('nonce')).toEqual(expect.any(String))
    expect(location.searchParams.get('response_mode')).toBe('query')
  })

  // On CDP, fetch goes through the proxy (NODE_USE_ENV_PROXY). Other HTTP clients may not.
  test('Should call Entra ID with fetch', async () => {
    await signIn(server)

    expect(fetchSpy).toHaveBeenCalledWith(
      entraIdUrls.discovery,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(tokenRequests(fetchSpy)).toEqual([
      expect.objectContaining({
        grant_type: 'authorization_code',
        code: 'auth-code',
        client_id: 'frontend-client-id',
        client_secret: 'frontend-client-secret'
      })
    ])
  })

  test('Should return the user to the page they asked for after sign in', async () => {
    const firstVisit = await server.inject({
      method: 'GET',
      url: '/?relativeYear=2025'
    })

    const { response } = await signIn(server, {
      cookie: sessionCookie(firstVisit)
    })

    expect(response.statusCode).toBe(statusCodes.redirect)
    expect(response.headers.location).toBe('/?relativeYear=2025')
  })

  describe('When a form is posted by a user who is not signed in', () => {
    async function postForm(referer) {
      return server.inject({
        method: 'POST',
        url: '/ChangeFinancialYear',
        headers: {
          host: 'calculator.test',
          ...(referer ? { referer } : {})
        },
        payload: { RelativeYear: '2025' }
      })
    }

    async function pageAfterSignIn(firstVisit) {
      const { response } = await signIn(server, {
        cookie: sessionCookie(firstVisit)
      })
      return response.headers.location
    }

    test('Should return them to the page the form was on after sign in', async () => {
      const posted = await postForm(
        'https://calculator.test/ChangeFinancialYear?from=home'
      )

      expect(posted.headers.location).toBe('/auth/sign-in')
      expect(await pageAfterSignIn(posted)).toBe(
        '/ChangeFinancialYear?from=home'
      )
    })

    test.each([
      ['from another site', 'https://elsewhere.test/ChangeFinancialYear'],
      ['that cannot be read', 'not a url'],
      ['missing', undefined]
    ])(
      'Should send them to the dashboard when the Referer is %s',
      async (_, referer) => {
        const posted = await postForm(referer)

        expect(await pageAfterSignIn(posted)).toBe('/')
      }
    )
  })

  test('Should start a new session at sign in, so the one from before is no use', async () => {
    const firstVisit = await server.inject({
      method: 'GET',
      url: '/'
    })
    const sessionBeforeSignIn = sessionCookie(firstVisit)

    await signIn(server, { cookie: sessionBeforeSignIn })

    const { headers } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: sessionBeforeSignIn }
    })
    expect(headers.location).toBe('/auth/sign-in')
  })

  test('Should audit signing in', async () => {
    await signIn(server)

    expect(audit).toHaveBeenCalledWith(
      {
        event: { action: 'sign-in', outcome: 'success' },
        user: {
          id: 'user-object-id',
          name: 'Jo Bloggs',
          roles: ['SASuperUser']
        }
      },
      'User signed in'
    )
  })

  test('Should show the sign in failed page, and audit it, when sign in fails', async () => {
    const signInResponse = await server.inject({
      method: 'GET',
      url: '/auth/sign-in'
    })
    const state = new URL(signInResponse.headers.location).searchParams.get(
      'state'
    )

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: `/signin-oidc?error=access_denied&state=${state}`,
      headers: { cookie: sessionCookie(signInResponse) }
    })

    expect(statusCode).toBe(statusCodes.unauthorized)
    expect(result).toEqual(
      expect.stringContaining('Sorry, you could not be signed in')
    )
    expect(result).toEqual(
      expect.stringContaining(
        '<a href="/" class="govuk-link">Try signing in again</a>'
      )
    )
    expect(audit).toHaveBeenCalledWith(
      {
        event: {
          action: 'sign-in',
          outcome: 'failure',
          reason: expect.any(String)
        }
      },
      'User could not sign in'
    )
  })

  test('Should show the sign in failed page when the callback has no sign-in cookie', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/signin-oidc?code=auth-code&state=forged'
    })

    expect(statusCode).toBe(statusCodes.unauthorized)
  })

  test('Should sign the user out of the frontend and Entra ID, and audit it', async () => {
    const { cookie } = await signIn(server)

    const signOut = await server.inject({
      method: 'GET',
      url: '/Account/SignOut',
      headers: { cookie }
    })

    expect(signOut.statusCode).toBe(statusCodes.redirect)
    expect(signOut.headers.location).toBe(
      'https://login.test/tenant-id/oauth2/v2.0/logout?post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2FAccount%2FSignedOut'
    )
    expect(audit).toHaveBeenCalledWith(
      {
        event: { action: 'sign-out', outcome: 'success', reason: 'user' },
        user: {
          id: 'user-object-id',
          name: 'Jo Bloggs',
          roles: ['SASuperUser']
        }
      },
      'User signed out'
    )

    const afterSignOut = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(afterSignOut.headers.location).toBe('/auth/sign-in')
  })

  test('Should show the signed out page without signing in', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/Account/SignedOut'
    })

    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe(
      'You have signed out - Calculate waste disposal fees'
    )
    expect(textOf(document.querySelector('h1'))).toBe('You have signed out')
    expect(textOf(document.querySelector('main'))).toContain(
      'Sign in again to continue.'
    )
    const signInButton = linkByText(document, 'Sign in')
    expect(signInButton.getAttribute('href')).toBe('/')
    expect(signInButton.getAttribute('role')).toBe('button')
  })

  test('Should refresh an access token that is about to expire', async () => {
    const { cookie } = await signIn(server, {
      accessToken: fakeAccessToken({ expiresIn: 60 })
    })
    const refreshedAccessToken = fakeAccessToken({ name: 'refreshed' })
    fetchSpy.mockClear()
    fetchSpy.mockImplementation(
      fakeEntraIdFetch({
        accessToken: refreshedAccessToken,
        refreshToken: 'refreshed-refresh-token'
      })
    )

    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.ok)
    expect(tokenRequests(fetchSpy)).toEqual([
      expect.objectContaining({
        grant_type: 'refresh_token',
        refresh_token: 'user-refresh-token',
        client_id: 'frontend-client-id',
        client_secret: 'frontend-client-secret',
        scope: 'openid profile offline_access api://calculator-api/.default'
      })
    ])
    expect(calculatorApi.getCalculatorRuns).toHaveBeenCalledWith(
      refreshedAccessToken,
      expect.anything()
    )
  })

  test('Should not refresh an access token that is still valid', async () => {
    const { cookie } = await signIn(server)
    fetchSpy.mockClear()

    await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(tokenRequests(fetchSpy)).toEqual([])
  })

  test('Should send the user to sign in again, and audit it, when refresh fails', async () => {
    const { cookie } = await signIn(server, {
      accessToken: fakeAccessToken({ expiresIn: 60 })
    })
    fetchSpy.mockImplementation(
      fakeEntraIdFetch({
        tokenError: Response.json({ error: 'invalid_grant' }, { status: 400 })
      })
    )

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/sign-in')
    expect(audit).toHaveBeenCalledWith(
      {
        event: {
          action: 'sign-out',
          outcome: 'success',
          reason: 'token refresh failed'
        },
        user: {
          id: 'user-object-id',
          name: 'Jo Bloggs',
          roles: ['SASuperUser']
        }
      },
      'User was signed out'
    )
  })

  test('Should send the user to sign in again when a refreshed ID token is not signed', async () => {
    const { cookie } = await signIn(server, {
      accessToken: fakeAccessToken({ expiresIn: 60 })
    })
    fetchSpy.mockImplementation(
      fakeEntraIdFetch({ signIdToken: async (claims) => fakeJwt(claims) })
    )

    const { headers } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(headers.location).toBe('/auth/sign-in')
  })

  test('Should not sign in with an ID token Entra ID did not sign', async () => {
    const { response, cookie } = await signIn(server, {
      signIdToken: async (claims) => fakeJwt(claims)
    })

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(response.result).toEqual(
      expect.stringContaining('Sorry, you could not be signed in')
    )
    expect(audit).toHaveBeenCalledWith(
      {
        event: {
          action: 'sign-in',
          outcome: 'failure',
          reason: expect.any(String)
        }
      },
      'User could not sign in'
    )

    const afterSignIn = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(afterSignIn.headers.location).toBe('/auth/sign-in')
  })

  describe('When the user does not have the role', () => {
    let cookie

    beforeEach(async () => {
      ;({ cookie } = await signIn(server, { claims: { roles: [] } }))
    })

    test.each([
      { url: '/', returnUrl: '%2F' },
      {
        url: '/ChangeFinancialYear?x=1',
        returnUrl: '%2FChangeFinancialYear%3Fx%3D1'
      },
      { url: '/StandardError', returnUrl: '%2FStandardError' }
    ])(
      'Should send them from $url to the access denied page, and audit it',
      async ({ url, returnUrl }) => {
        const { statusCode, headers } = await server.inject({
          method: 'GET',
          url,
          headers: { cookie }
        })

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe(
          `/Account/AccessDenied?ReturnUrl=${returnUrl}`
        )
        expect(audit).toHaveBeenCalledWith(
          {
            event: {
              action: 'access',
              outcome: 'failure',
              reason: 'missing role'
            },
            user: { id: 'user-object-id', name: 'Jo Bloggs', roles: [] }
          },
          'User was denied access'
        )
        expect(calculatorApi.getCalculatorRuns).not.toHaveBeenCalled()
      }
    )

    test('Should send a form they post to the access denied page', async () => {
      const { statusCode, headers } = await server.inject({
        method: 'POST',
        url: '/ChangeFinancialYear',
        headers: { cookie },
        payload: { RelativeYear: '2026' }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe(
        '/Account/AccessDenied?ReturnUrl=%2FChangeFinancialYear'
      )
    })

    test('Should let them sign out', async () => {
      const { statusCode, headers } = await server.inject({
        method: 'GET',
        url: '/Account/SignOut',
        headers: { cookie }
      })

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toContain('/oauth2/v2.0/logout')
    })

    test('Should show the access denied page, with who is signed in', async () => {
      const { statusCode, result } = await server.inject({
        method: 'GET',
        url: '/Account/AccessDenied?ReturnUrl=%2F',
        headers: { cookie }
      })
      const document = parseHtml(result)

      expect(statusCode).toBe(statusCodes.forbidden)
      expect(textOf(document.querySelector('#account-menu'))).toContain(
        'Jo Bloggs'
      )
      expect(linkByText(document, 'Sign out')).not.toBeNull()
    })
  })

  test('Should send a user whose ID token has no roles to the access denied page', async () => {
    const { cookie } = await signIn(server, { claims: { roles: undefined } })

    const { headers } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(headers.location).toBe('/Account/AccessDenied?ReturnUrl=%2F')
  })

  test('Should let a user with the role in', async () => {
    const { cookie } = await signIn(server)

    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.ok)
  })

  test('Should show the access denied page without signing in', async () => {
    const { statusCode, result } = await server.inject({
      method: 'GET',
      url: '/Account/AccessDenied'
    })
    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.forbidden)
    expect(document.title).toBe(
      'You do not have permission to access this service - Calculate waste disposal fees'
    )
    expect(textOf(document.querySelector('h1'))).toBe(
      'You do not have permission to access this service'
    )
    expect(textOf(document.querySelector('main'))).toBe(
      'You do not have permission to access this service ' +
        'Your account does not have access to this service. ' +
        'How to request access ' +
        'Ask a Defra colleague with access to ServiceNow to request access to Calculate waste disposal fees for you. ' +
        'If you have access to ServiceNow, you can follow the instructions to submit the request yourself. ' +
        'Read the access request instructions (opens in a new tab)'
    )
    const instructions = linkByText(
      document,
      'Read the access request instructions (opens in a new tab)'
    )
    expect(instructions.getAttribute('href')).toBe(
      config.get('accessRequestInstructionsUrl')
    )
    expect(instructions.getAttribute('target')).toBe('_blank')
    expect(instructions.getAttribute('rel')).toBe('noreferrer noopener')
    expect(document.querySelector('#account-menu')).toBeNull()
  })

  test("Should show the service's name on the access denied page, not as a link", async () => {
    const { result } = await server.inject({
      method: 'GET',
      url: '/Account/AccessDenied'
    })
    const document = parseHtml(result)

    expect(
      textOf(document.querySelector('.govuk-service-navigation__service-name'))
    ).toBe('Calculate waste disposal fees')
    expect(
      linkByText(document, 'Calculate waste disposal fees')
    ).toBeUndefined()
  })
})

describe('#auth with a session from before roles were kept', () => {
  let server

  beforeAll(async () => {
    server = await createServer({ calculatorApi: stubCalculatorApi() })
    server.route({
      method: 'GET',
      path: '/test/forget-roles',
      handler(request) {
        const { roles, ...user } = request.yar.get(sessionKeys.user)
        request.yar.set(sessionKeys.user, user)
        return 'ok'
      }
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should send the user to sign in again', async () => {
    const { cookie } = await signIn(server)
    await server.inject({
      method: 'GET',
      url: '/test/forget-roles',
      headers: { cookie }
    })

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/ChangeFinancialYear',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toBe('/auth/sign-in')
  })
})

describe('#auth when Entra ID is not configured', () => {
  let server

  beforeAll(async () => {
    config.set('entraId.clientSecret', '')
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    config.set('entraId.clientSecret', 'frontend-client-secret')
    await server.stop({ timeout: 0 })
  })

  test.each(['/auth/sign-in', '/signin-oidc'])(
    'Should say which settings are missing on %s instead of redirecting',
    async (url) => {
      const { statusCode, result } = await server.inject({
        method: 'GET',
        url
      })

      expect(statusCode).toBe(statusCodes.serviceUnavailable)
      expect(result).toEqual(expect.stringContaining('Sign-in is not set up'))
      expect(result).toEqual(
        expect.stringContaining('<code>ENTRA_ID_CLIENT_SECRET</code>')
      )
      expect(result).not.toEqual(
        expect.stringContaining('<code>ENTRA_ID_CLIENT_ID</code>')
      )
    }
  )
})
