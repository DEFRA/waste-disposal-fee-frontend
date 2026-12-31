import { Readable } from 'node:stream'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { calculatorRun } from '#/test-helpers/calculator-runs.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

describe('#fileDownload', () => {
  const calculatorApi = stubCalculatorApi()
  const loggedError = vi.fn()
  let accessToken
  let server
  let cookie

  beforeAll(async () => {
    server = await createServer({ calculatorApi })
    server.ext('onPreHandler', (request, h) => {
      request.logger.error = loggedError
      return h.continue
    })
    await server.initialize()
  })

  beforeEach(async () => {
    accessToken = fakeAccessToken()
    ;({ cookie } = await signIn(server, { accessToken }))
    loggedError.mockReset()
    calculatorApi.getCalculatorRun
      .mockReset()
      .mockResolvedValue(calculatorRun({ runId: 12 }))
    calculatorApi.downloadResultFile.mockReset().mockResolvedValue({
      body: Readable.from([Buffer.from('a,b\n'), Buffer.from('1,2\n')], {
        objectMode: false
      }),
      contentType: 'text/csv',
      fileName: '12-June run_Results File_20260601.csv'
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
    return response
  }

  describe('Downloading the results file', () => {
    test("Should download the file with the API's name, type and contents", async () => {
      const { statusCode, headers, payload } = await get(
        '/DownloadResultFile/12'
      )

      expect(calculatorApi.downloadResultFile).toHaveBeenCalledWith(
        accessToken,
        12
      )
      expect(statusCode).toBe(statusCodes.ok)
      expect(headers['content-type']).toBe('text/csv')
      expect(headers['content-disposition']).toBe(
        `attachment; filename="12-June run_Results File_20260601.csv"; filename*=UTF-8''12-June%20run_Results%20File_20260601.csv`
      )
      expect(payload).toBe('a,b\n1,2\n')
    })

    test('Should send the user to the standard error page when the API gives no run', async () => {
      calculatorApi.getCalculatorRun.mockResolvedValue(null)

      const { statusCode, headers } = await get('/DownloadResultFile/12')

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/StandardError')
      expect(calculatorApi.downloadResultFile).not.toHaveBeenCalled()
    })

    test.each(['getCalculatorRun', 'downloadResultFile'])(
      'Should say the download failed, and log why, when %s fails',
      async (call) => {
        const cause = new Error(
          'Calculator API GET /v1/DownloadResult/12 failed (500 )'
        )
        calculatorApi[call].mockRejectedValue(cause)

        const { statusCode, headers } = await get('/DownloadResultFile/12')

        expect(statusCode).toBe(statusCodes.redirect)
        expect(headers.location).toBe('/DownloadError')
        expect(loggedError).toHaveBeenCalledWith(
          cause,
          'Could not download the results file for run 12: Calculator API GET /v1/DownloadResult/12 failed (500 )'
        )
      }
    )

    test('Should not find a file for a run ID that is not a number', async () => {
      const { statusCode } = await get('/DownloadResultFile/abc')

      expect(statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('The download error page', () => {
    test('Should say the file was not downloaded, with ways to carry on', async () => {
      const response = await get('/DownloadError')
      const document = parseHtml(response.result)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'There was a problem downloading this file - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('h1'))).toBe(
        'There was a problem downloading this file'
      )
      expect(textOf(document.querySelector('p.govuk-body-m'))).toBe(
        'This file has not been downloaded.'
      )
      const tryAgain = linkByText(document, 'Try again')
      expect(tryAgain.getAttribute('href')).toBe('/')
      expect(tryAgain.classList).toContain('govuk-button')
      expect(tryAgain.hasAttribute('data-app-history-back')).toBe(true)
      expect(
        linkByText(document, 'Return to the dashboard').getAttribute('href')
      ).toBe('/')
      expect(
        document.querySelector('.govuk-back-link').getAttribute('href')
      ).toBe('/')
      expect(
        [...document.querySelectorAll('script')].some((script) =>
          script.getAttribute('src')?.includes('history-back')
        )
      ).toBe(true)
    })
  })
})
