import { readFileSync } from 'node:fs'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { multipartForm } from '#/test-helpers/multipart.js'
import {
  disposalCost,
  disposalCostSet
} from '#/test-helpers/local-authority-disposal-costs.js'
import {
  headingByText,
  linkByText,
  parseHtml,
  textOf,
  textsOf
} from '#/test-helpers/html.js'

/**
 * The local authority disposal costs pages. The shared upload pages are
 * tested through the default parameters upload in
 * src/server/common/csv-upload; these check what this upload sets.
 */
describe('Local authority disposal costs', () => {
  const calculatorApi = stubCalculatorApi()
  let accessToken
  let now
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({ calculatorApi, clock: () => now })
    await server.initialize()
  })

  beforeEach(async () => {
    now = new Date('2026-10-01T12:00:00Z')
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue(
      disposalCostSet()
    )
    calculatorApi.saveLocalAuthorityDisposalCosts.mockResolvedValue({
      saved: true
    })
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function get(url) {
    const response = await server.inject({
      method: 'GET',
      url,
      headers: { cookie }
    })
    cookie = mergeCookies(cookie, sessionCookie(response))

    return { ...response, document: parseHtml(response.result) }
  }

  async function csrfToken() {
    const { document } = await get('/LocalAuthorityUploadFile')
    return document.querySelector('input[name="crumb"]').value
  }

  async function upload(text) {
    const { payload, headers } = multipartForm({ crumb: await csrfToken() }, [
      { name: 'fileUpload', filename: 'costs.csv', bytes: text }
    ])
    const response = await server.inject({
      method: 'POST',
      url: '/LocalAuthorityUploadFile/Upload',
      headers: { ...headers, cookie },
      payload
    })

    return { ...response, document: parseHtml(response.result) }
  }

  describe('View page', () => {
    function nationRows(document, nation) {
      const list = headingByText(document, nation).nextElementSibling
      return [...list.querySelectorAll('.govuk-summary-list__row')].map(
        (row) => {
          const cost = row.querySelector('dd')
          return [
            textOf(row.querySelector('dt.govuk-summary-list__key')),
            textOf(cost),
            cost.getAttribute('class'),
            cost.id
          ]
        }
      )
    }

    test('Should ask for the costs as the signed-in user', async () => {
      await get('/ViewLocalAuthorityDisposalCosts')

      expect(calculatorApi.getLocalAuthorityDisposalCosts).toHaveBeenCalledWith(
        accessToken,
        expect.anything()
      )
    })

    test('Should show the financial year, title, back link and who last updated them', async () => {
      const { statusCode, document } = await get(
        '/ViewLocalAuthorityDisposalCosts'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Local authority disposal costs - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('.govuk-caption-l'))).toBe(
        'Financial year 2026 to 2027'
      )
      expect(document.querySelector('h1').textContent).toBe(
        'Local authority disposal costs'
      )
      expect(linkByText(document, 'Back').getAttribute('href')).toBe('/')
      expect(textOf(document.querySelector('h1').nextElementSibling)).toBe(
        'Last updated by Test User at 16:20 on 26 November 2026'
      )
    })

    test('Should show each nation, with its costs in pounds and their ids', async () => {
      const { document } = await get('/ViewLocalAuthorityDisposalCosts')

      expect(textsOf(document.querySelectorAll('h2.govuk-heading-l'))).toEqual([
        'England',
        'Wales'
      ])
      expect(nationRows(document, 'England')).toEqual([
        [
          'Aluminium',
          '£5,000.00',
          'govuk-summary-list__actions',
          'lapcap-value-ENG-AL'
        ],
        [
          'Other materials',
          '£3,400.50',
          'govuk-summary-list__actions',
          'lapcap-value-ENG-OT'
        ]
      ])
      expect(nationRows(document, 'Wales')).toEqual([
        [
          'Aluminium',
          '-£1,750.00',
          'govuk-summary-list__actions',
          'lapcap-value-WLS-AL'
        ],
        ['Glass', '£0.00', 'govuk-summary-list__actions', 'lapcap-value-WLS-GL']
      ])
    })

    test('Should link to uploading new costs and back to the dashboard', async () => {
      const { document } = await get('/ViewLocalAuthorityDisposalCosts')

      expect(
        linkByText(document, 'Upload new costs').getAttribute('href')
      ).toBe('/LocalAuthorityUploadFile')
      expect(
        linkByText(document, 'Back to dashboard').getAttribute('href')
      ).toBe('/')
      expect(document.querySelector('form')).toBeNull()
    })

    test('Should say they are not set', async () => {
      calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue(null)

      const { document } = await get('/ViewLocalAuthorityDisposalCosts')

      expect(textOf(document.querySelector('.govuk-caption-xl'))).toBe(
        'Local authority disposal cost data has not been updated yet.'
      )
      expect(textOf(document.querySelector('hr + p'))).toBe(
        'You will need to download the most recent local authority disposal cost file and upload it here before you can run any calculations.'
      )
      expect(
        linkByText(
          document,
          'Upload local authority disposal costs'
        ).getAttribute('href')
      ).toBe('/LocalAuthorityUploadFile')
      expect(
        linkByText(document, 'Return to the dashboard').getAttribute('href')
      ).toBe('/')
      expect(document.querySelector('h2.govuk-heading-l')).toBeNull()
      expect(document.body.textContent).not.toContain('Last updated')
    })

    test('Should show the error page for a cost that is not a number', async () => {
      calculatorApi.getLocalAuthorityDisposalCosts.mockResolvedValue([
        disposalCost({ totalCost: 'lots' })
      ])

      const { statusCode, headers } = await get(
        '/ViewLocalAuthorityDisposalCosts'
      )

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/StandardError')
    })

    test('Should show the error page when the API cannot be reached', async () => {
      calculatorApi.getLocalAuthorityDisposalCosts.mockRejectedValue(
        new Error('Calculator API could not be reached')
      )

      const { statusCode, headers } = await get(
        '/ViewLocalAuthorityDisposalCosts'
      )

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/StandardError')
    })
  })

  describe('Uploading', () => {
    test('Should show the upload page for local authority costs', async () => {
      const { statusCode, document } = await get('/LocalAuthorityUploadFile')

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Upload new local authority costs - Calculate waste disposal fees'
      )
      expect(document.querySelector('h1').textContent).toBe(
        'Upload new local authority costs'
      )
      expect(linkByText(document, 'Back').getAttribute('href')).toBe(
        '/ViewLocalAuthorityDisposalCosts'
      )
      expect(document.body.textContent).toContain(
        "Make sure you're using the latest version of the local authority costs spreadsheet template."
      )
      expect(
        linkByText(
          document,
          'Download default local authority costs template'
        ).getAttribute('href')
      ).toBe('/LocalAuthorityUploadFile/DownloadCsvTemplate')
      expect(document.querySelector('form').getAttribute('action')).toBe(
        '/LocalAuthorityUploadFile/Upload'
      )
    })

    test("Should send the costs to be saved, then go on to this upload's pages", async () => {
      const { document } = await upload(
        'country,material,total_cost\nEngland,Glass,1\n'
      )

      const data = document.querySelector(
        '[data-module="app-csv-upload-processing"]'
      ).dataset
      expect(data.processUrl).toBe('/LocalAuthorityUploadFile/Process')
      expect(data.successUrl).toBe('/LocalAuthorityConfirmation')
      expect(data.errorUrl).toBe('/LocalAuthorityUploadFile/Errors')
    })

    test('Should save the costs as the user', async () => {
      const request = {
        filename: 'costs.csv',
        relativeYear: 2026,
        values: [
          { country: 'England', material: 'Glass', totalCost: '1000.50' }
        ]
      }

      const { statusCode } = await server.inject({
        method: 'POST',
        url: '/LocalAuthorityUploadFile/Process',
        headers: {
          cookie,
          'content-type': 'application/json; charset=utf-8',
          'x-csrf-token': await csrfToken()
        },
        payload: JSON.stringify(request)
      })

      expect(statusCode).toBe(statusCodes.noContent)
      expect(
        calculatorApi.saveLocalAuthorityDisposalCosts
      ).toHaveBeenCalledWith(accessToken, request)
    })

    test('Should download the spreadsheet template', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/LocalAuthorityUploadFile/DownloadCsvTemplate',
        headers: { cookie }
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.headers['content-disposition']).toBe(
        'attachment; filename=LapcapParameterTemplate.xlsx'
      )
      expect(response.rawPayload).toEqual(
        readFileSync(new URL('./LapcapParameterTemplate.xlsx', import.meta.url))
      )
    })

    test('Should say the costs are saved for the year', async () => {
      const { document } = await get('/LocalAuthorityConfirmation')

      expect(document.title).toBe(
        'Calculator local authority disposal costs saved for 2026 to 2027 - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('.govuk-panel__title'))).toBe(
        'Calculator local authority disposal costs saved for 2026 to 2027'
      )
      expect(
        linkByText(
          document,
          'View Local authority disposal costs'
        ).getAttribute('href')
      ).toBe('/ViewLocalAuthorityDisposalCosts')
    })
  })

  test.each([
    '/ViewLocalAuthorityDisposalCosts',
    '/LocalAuthorityUploadFile',
    '/LocalAuthorityUploadFile/DownloadCsvTemplate',
    '/LocalAuthorityConfirmation'
  ])('Should ask a signed-out user to sign in for %s', async (url) => {
    const { statusCode, headers } = await server.inject({ method: 'GET', url })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toContain('/auth/sign-in')
  })
})
