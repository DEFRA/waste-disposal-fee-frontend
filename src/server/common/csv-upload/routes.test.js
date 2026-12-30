import { readFileSync } from 'node:fs'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { mergeCookies, sessionCookie, signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'
import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import { multipartForm } from '#/test-helpers/multipart.js'
import { linkByText, parseHtml, textOf, textsOf } from '#/test-helpers/html.js'

const validCsv = [
  'Parameter Unique Ref,Parameter Type,Parameter Category,Parameter Value',
  'Parameter upload version v1.0,,,',
  'COMC-AL,Communication costs by material,Aluminium,"£2,870.00"',
  'COMC-GL,Communication costs by material,Glass, 4800 ',
  ''
].join('\r\n')

const validationProblem = (errors) =>
  JSON.stringify({
    type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
    title: 'One or more validation errors occurred.',
    status: 400,
    errors
  })

/**
 * The shared upload routes, through the default parameters upload. The
 * pages' logic is tested in upload-pages.test.js, and what the local
 * authority disposal costs upload sets in its own folder.
 */
describe('CSV upload routes', () => {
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
    calculatorApi.saveDefaultParameters.mockResolvedValue({ saved: true })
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

  /**
   * @returns the CSRF token from the upload page's form
   */
  async function csrfToken() {
    const { document } = await get('/DefaultParametersUploadFile')
    return document.querySelector('input[name="crumb"]').value
  }

  async function upload(files, { crumb } = {}) {
    const token = crumb ?? (await csrfToken())
    const { payload, headers } = multipartForm(
      token ? { crumb: token } : {},
      files
    )
    const response = await server.inject({
      method: 'POST',
      url: '/DefaultParametersUploadFile/Upload',
      headers: { ...headers, cookie },
      payload
    })

    return { ...response, document: parseHtml(response.result) }
  }

  function csvFile(bytes, filename = 'parameters.csv') {
    return [{ name: 'fileUpload', filename, bytes }]
  }

  async function process(body, { token } = {}) {
    const crumb = token === undefined ? await csrfToken() : token
    return server.inject({
      method: 'POST',
      url: '/DefaultParametersUploadFile/Process',
      headers: {
        cookie,
        'content-type': 'application/json; charset=utf-8',
        ...(crumb ? { 'x-csrf-token': crumb } : {})
      },
      payload: JSON.stringify(body)
    })
  }

  function errorList(document) {
    return textsOf(document.querySelectorAll('#file-upload-error-details li'))
  }

  describe('Upload page', () => {
    test('Should show the page for the current financial year', async () => {
      const { statusCode, document } = await get('/DefaultParametersUploadFile')

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Upload new default calculator parameters - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('.govuk-caption-l'))).toBe(
        'Financial year 2026 to 2027'
      )
      expect(document.querySelector('h1').textContent).toBe(
        'Upload new default calculator parameters'
      )
      expect(linkByText(document, 'Back').getAttribute('href')).toBe(
        '/ViewDefaultParameters'
      )
    })

    test('Should link to the template', async () => {
      const { document } = await get('/DefaultParametersUploadFile')

      expect(
        linkByText(
          document,
          'Download default parameters spreadsheet template'
        ).getAttribute('href')
      ).toBe('/DefaultParametersUploadFile/DownloadCsvTemplate')
    })

    test('Should have a form to upload one file', async () => {
      const { document } = await get('/DefaultParametersUploadFile')

      const form = document.querySelector('form')
      expect(form.getAttribute('action')).toBe(
        '/DefaultParametersUploadFile/Upload'
      )
      expect(form.getAttribute('enctype')).toBe('multipart/form-data')
      const input = document.getElementById('file-upload-input')
      expect(input.getAttribute('type')).toBe('file')
      expect(input.getAttribute('name')).toBe('fileUpload')
      expect(input.getAttribute('aria-describedby')).toBe(
        'file-upload-requirements'
      )
      expect(input.hasAttribute('aria-invalid')).toBe(false)
      expect(
        textOf(document.querySelector('label[for="file-upload-input"]'))
      ).toBe('Choose file')
      expect(textOf(document.getElementById('file-upload-requirements'))).toBe(
        'The file must be: smaller than 50KB in CSV format It may take a few minutes for your file to upload - do not close the window while the file is uploading.'
      )
      expect(textOf(document.getElementById('btnUploadFile'))).toBe(
        'Upload file'
      )
      expect(document.querySelector('.govuk-error-summary')).toBeNull()
    })
  })

  describe('Problems with the file', () => {
    test('Should take a form sent without a file as no file chosen', async () => {
      const { statusCode, document } = await upload(csvFile('', ''))

      expect(statusCode).toBe(statusCodes.ok)
      expect(errorList(document)).toEqual(['Please select a file'])
    })

    test('Should show one error as the GOV.UK file upload pattern does', async () => {
      const { document } = await upload(csvFile('', ''))

      const summary = document.querySelector('.govuk-error-summary')
      expect(textOf(summary.querySelector('h2'))).toBe(
        'There is a problem with the file you uploaded'
      )
      const summaryLink = linkByText(summary, 'The file contains 1 error')
      expect(summaryLink.getAttribute('href')).toBe('#file-upload-input')
      expect(
        textOf(document.querySelector('.govuk-form-group--error > h2'))
      ).toBe('Fix the error before uploading the file again')
      expect(
        textOf(document.getElementById('file-upload-error-call-to-action'))
      ).toBe('Error: The file contains 1 error')
      const input = document.getElementById('file-upload-input')
      expect(input.getAttribute('aria-describedby')).toBe(
        'file-upload-requirements file-upload-error-call-to-action file-upload-error-details'
      )
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(
        textOf(document.querySelector('label[for="file-upload-input"]'))
      ).toBe('Choose file again')
    })

    test('Should say a file far over 50KB is too big, without reading it', async () => {
      const { statusCode, document } = await upload(
        csvFile('a'.repeat(10 * 1024 * 1024 + 1))
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(errorList(document)).toEqual(['The CSV must be smaller than 50KB'])
      expect(document.querySelector('input[name="crumb"]').value).not.toBe('')
    })

    test('Should read the file as its bytes, whatever type the browser gives it', async () => {
      const { document } = await upload([
        {
          name: 'fileUpload',
          filename: 'parameters.csv',
          contentType: 'application/json',
          bytes: 'Parameter Unique Ref,Parameter Value\r\nCOMC-AL\r\n'
        }
      ])

      expect(errorList(document)).toEqual([
        'Row 2 does not have a value for every column.'
      ])
    })

    test('Should refuse an upload without the CSRF token', async () => {
      const { statusCode } = await upload(csvFile(validCsv), { crumb: '' })

      expect(statusCode).toBe(statusCodes.forbidden)
    })
  })

  describe('Uploading page', () => {
    function uploadingData(document) {
      return document.querySelector('[data-module="app-csv-upload-processing"]')
        .dataset
    }

    test('Should go on to send the values to be saved', async () => {
      const { statusCode, document } = await upload(csvFile(validCsv))

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Uploading file and validating data - Calculate waste disposal fees'
      )
      expect(document.querySelector('h1').textContent).toBe(
        'Uploading file and validating data'
      )
      const data = uploadingData(document)
      expect(data.processUrl).toBe('/DefaultParametersUploadFile/Process')
      expect(data.successUrl).toBe('/DefaultParametersConfirmation')
      expect(data.errorUrl).toBe('/DefaultParametersUploadFile/Errors')
      expect(data.csrfToken).not.toBe('')
      expect(
        document.querySelector(
          'script[src$="src/client/javascripts/csv-upload-processing.js"]'
        )
      ).not.toBeNull()
      expect(
        document.querySelector(
          'img[alt="spinning wheel to show the file is loading"]'
        )
      ).not.toBeNull()
    })

    test('Should send the values as they are, without the template version row', async () => {
      const { document } = await upload(csvFile(validCsv))

      expect(JSON.parse(uploadingData(document).payload)).toEqual({
        filename: 'parameters.csv',
        relativeYear: 2026,
        parameters: [
          { id: 'COMC-AL', value: '£2,870.00' },
          { id: 'COMC-GL', value: ' 4800 ' }
        ]
      })
    })

    test('Should not show the user nav row', async () => {
      const { document } = await upload(csvFile(validCsv))

      expect(document.querySelector('.app-user-nav')).toBeNull()
    })
  })

  describe('Saving', () => {
    const request = {
      filename: 'parameters.csv',
      relativeYear: 2026,
      parameters: [{ id: 'COMC-AL', value: '£2,870.00' }]
    }

    test('Should save the values as the user', async () => {
      const { statusCode } = await process(request)

      expect(statusCode).toBe(statusCodes.noContent)
      expect(calculatorApi.saveDefaultParameters).toHaveBeenCalledWith(
        accessToken,
        request
      )
    })

    test('Should refuse to save without the CSRF token', async () => {
      const { statusCode } = await process(request, { token: '' })

      expect(statusCode).toBe(statusCodes.forbidden)
      expect(calculatorApi.saveDefaultParameters).not.toHaveBeenCalled()
    })

    test("Should show the API's reasons, once, when it rejects them", async () => {
      calculatorApi.saveDefaultParameters.mockResolvedValue({
        saved: false,
        body: validationProblem({
          Parameters: ['The parameter COFF-DT is missing.'],
          'Parameters[0]': ['The parameter COMC-AL must be a number.']
        })
      })

      const { statusCode } = await process(request)
      const { document } = await get('/DefaultParametersUploadFile/Errors')

      expect(statusCode).toBe(statusCodes.badRequest)
      expect(document.title).toBe(
        'Error: Upload new default calculator parameters - Calculate waste disposal fees'
      )
      expect(errorList(document)).toEqual([
        'The parameter COFF-DT is missing.',
        'The parameter COMC-AL must be a number.'
      ])
      const again = await get('/DefaultParametersUploadFile/Errors')
      expect(again.headers.location).toBe('/StandardError')
    })

    // The uploading page's script then goes to the errors page, which has
    // nothing to show, so the error page: as .NET
    test('Should fail when the API cannot be reached', async () => {
      calculatorApi.saveDefaultParameters.mockRejectedValue(
        new Error('Calculator API could not be reached')
      )

      const { statusCode, headers } = await process(request)

      expect(statusCode).toBe(statusCodes.redirect)
      expect(headers.location).toBe('/StandardError')
    })
  })

  describe('Template', () => {
    test('Should download the spreadsheet template', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/DefaultParametersUploadFile/DownloadCsvTemplate',
        headers: { cookie }
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      expect(response.headers['content-disposition']).toBe(
        'attachment; filename=DefaultParameterTemplate.xlsx'
      )
      expect(response.rawPayload).toEqual(
        readFileSync(
          new URL(
            '../../routes/default-parameters/DefaultParameterTemplate.xlsx',
            import.meta.url
          )
        )
      )
    })
  })

  describe('Confirmation page', () => {
    test('Should say the parameters are saved for the year', async () => {
      const { statusCode, document } = await get(
        '/DefaultParametersConfirmation'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(document.title).toBe(
        'Calculator parameters saved for 2026 to 2027 - Calculate waste disposal fees'
      )
      expect(textOf(document.querySelector('.govuk-panel__title'))).toBe(
        'Calculator parameters saved for 2026 to 2027'
      )
      expect(textOf(document.querySelector('h2.govuk-heading-m + p'))).toBe(
        'You need both calculator parameters and local authority disposal costs for 2026 to 2027 before you can create a new calculation run.'
      )
      expect(
        linkByText(document, 'View default calculator parameters').getAttribute(
          'href'
        )
      ).toBe('/ViewDefaultParameters')
      expect(
        linkByText(document, 'Return to dashboard').getAttribute('href')
      ).toBe('/')
      expect(textOf(document.querySelector('.app-user-nav'))).toBe('')
    })
  })

  test.each([
    '/ViewDefaultParameters',
    '/DefaultParametersUploadFile',
    '/DefaultParametersUploadFile/DownloadCsvTemplate',
    '/DefaultParametersConfirmation'
  ])('Should ask a signed-out user to sign in for %s', async (url) => {
    const { statusCode, headers } = await server.inject({ method: 'GET', url })

    expect(statusCode).toBe(statusCodes.redirect)
    expect(headers.location).toContain('/auth/sign-in')
  })
})
