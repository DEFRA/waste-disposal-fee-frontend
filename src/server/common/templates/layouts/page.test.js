import { authPaths } from '#/server/auth/entra-id.js'
import { createServer } from '#/server/server.js'
import { signIn } from '#/test-helpers/sign-in.js'
import {
  headingByText,
  linkByText,
  parseHtml,
  textOf
} from '#/test-helpers/html.js'

describe('#pageLayout', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    // A page with nothing but the layout, so the layout is tested on its own
    server.route({
      method: 'GET',
      path: '/layout-test',
      handler: (_request, h) =>
        h.view('error/index', {
          pageTitle: 'Test page',
          heading: 'Test page',
          paragraphs: []
        })
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function getPage(cookie, url = '/layout-test') {
    const { result } = await server.inject({
      method: 'GET',
      url,
      headers: cookie ? { cookie } : {}
    })

    return parseHtml(result)
  }

  describe('When signed in', () => {
    let document

    beforeAll(async () => {
      const { cookie } = await signIn(server)
      document = await getPage(cookie)
    })

    test('Should be titled after the page, then the service', () => {
      expect(document.title).toBe('Test page - Calculate waste disposal fees')
    })

    test('Should show the Defra header, not the GOV.UK one', () => {
      const header = document.querySelector('header')

      expect(header.querySelector('p').innerHTML.trim()).toBe(
        'Department for Environment<br>Food &amp; Rural Affairs'
      )
      expect(linkByText(document, 'GOV.UK')).toBeUndefined()
    })

    test('Should show who is signed in, and the sign out link, in the service band', () => {
      const band = document.querySelector(
        'section[aria-label="Service information"]'
      )
      const accountMenu = band.querySelector('#account-menu')
      const [user, signOut] = accountMenu.querySelectorAll('li')

      expect(accountMenu.classList).toContain('defra-internal-account-menu')

      expect(textOf(user)).toBe('Signed in as Jo Bloggs')
      expect(user.querySelector('.govuk-visually-hidden').textContent).toBe(
        'Signed in as '
      )
      expect(linkByText(signOut, 'Sign out').getAttribute('href')).toBe(
        '/Account/SignOut'
      )
    })

    test('Should link the service name to the home page', () => {
      const serviceNavigation = document.querySelector(
        '.govuk-service-navigation'
      )

      expect(
        linkByText(
          serviceNavigation,
          'Calculate waste disposal fees'
        ).getAttribute('href')
      ).toBe('/')
    })

    test('Should show the Defra footer with help and support links', () => {
      const footer = document.querySelector('footer')

      expect(headingByText(footer, 'Get help')).toBeDefined()
      expect(textOf(footer)).toContain(
        'Email: eprcustomerservice@defra.gov.uk Telephone: 0300 060 0002 Monday to Friday, 8:30am to 4:30pm'
      )
      expect(
        linkByText(footer, 'eprcustomerservice@defra.gov.uk').getAttribute(
          'href'
        )
      ).toBe('mailto:eprcustomerservice@defra.gov.uk')
      expect(
        [...footer.querySelectorAll('.govuk-footer__inline-list a')].map(
          (link) => [textOf(link), link.getAttribute('href')]
        )
      ).toEqual([
        ['Cookies', 'https://www.gov.uk/help/cookies'],
        ['Privacy', 'https://www.gov.uk/help/privacy-notice'],
        [
          'Accessibility statement',
          'https://www.gov.uk/help/accessibility-statement'
        ]
      ])
      expect(linkByText(footer, 'Open Government Licence v3.0')).toBeDefined()
      expect(linkByText(footer, '© Crown copyright')).toBeDefined()
    })

    test('Should use the Defra favicon and theme colour, with no phase banner', () => {
      expect(
        document
          .querySelector('link[rel="icon"][sizes="48x48"]')
          .getAttribute('href')
      ).toContain('src/client/assets/images/favicon.ico')
      expect(
        document
          .querySelector('meta[name="theme-color"]')
          .getAttribute('content')
      ).toBe('#00a33b')
      expect(document.querySelector('.govuk-phase-banner')).toBeNull()
    })
  })

  test('Should show no account menu when signed out', async () => {
    const document = await getPage(undefined, authPaths.signedOut)
    const band = document.querySelector(
      'section[aria-label="Service information"]'
    )

    expect(linkByText(band, 'Sign out')).toBeUndefined()
    expect(band.querySelector('li')).toBeNull()
  })
})
