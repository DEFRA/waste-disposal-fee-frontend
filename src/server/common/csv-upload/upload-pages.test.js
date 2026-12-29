import { stubCalculatorApi } from '#/test-helpers/stub-calculator-api.js'
import {
  saveUpload,
  showConfirmation,
  showFileTooBig,
  showUploadErrors,
  showUploadPage,
  submitUpload,
  uploadPage
} from './upload-pages.js'

/**
 * A made-up kind of upload, to test the shared pages apart from any real one
 */
const upload = {
  title: 'Upload new things',
  columns: [
    { name: 'Thing Ref', key: 'id' },
    { name: 'Thing Value', key: 'value' }
  ],
  paths: {
    back: '/Things',
    page: '/ThingsUpload',
    upload: '/ThingsUpload/Upload',
    process: '/ThingsUpload/Process',
    errors: '/ThingsUpload/Errors',
    template: '/ThingsUpload/Template',
    confirmation: '/ThingsSaved'
  },
  template: {
    description: 'Use the latest things template.',
    linkText: 'Download the things template'
  },
  confirmation: {
    title: (financialYear) => `Things saved for ${financialYear}`,
    viewLink: '/Things',
    viewLinkText: 'View things'
  },
  sessionKey: 'thingsUploadErrors',
  saveRequest: ({ filename, relativeYear, records }) => ({
    name: filename,
    year: relativeYear,
    things: records
  }),
  readSaveRequest: (body) => (body?.things ? body : undefined),
  save: (calculatorApi, accessToken, request) =>
    calculatorApi.saveDefaultParameters(accessToken, request)
}

const year = {
  sessionRelativeYear: undefined,
  now: new Date('2026-10-01T12:00:00Z'),
  relativeYearStartingMonth: 4
}

function csvFile(text, filename = 'things.csv') {
  return { filename, bytes: new TextEncoder().encode(text) }
}

const validationProblem = (errors) =>
  JSON.stringify({
    type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
    errors
  })

describe('#uploadPage', () => {
  test('Should show the page for the year, without errors', () => {
    expect(uploadPage({ upload, relativeYear: 2026 })).toEqual({
      pageTitle: 'Upload new things',
      heading: 'Upload new things',
      financialYear: '2026 to 2027',
      backLink: '/Things',
      template: {
        description: 'Use the latest things template.',
        linkText: 'Download the things template',
        href: '/ThingsUpload/Template'
      },
      uploadUrl: '/ThingsUpload/Upload',
      errors: [],
      errorCount: undefined,
      fixHeading: 'Fix the error before uploading the file again'
    })
  })

  test('Should start the title with "Error: " and count one error', () => {
    expect(
      uploadPage({ upload, relativeYear: 2026, errors: ['One'] })
    ).toMatchObject({
      pageTitle: 'Error: Upload new things',
      heading: 'Upload new things',
      errors: ['One'],
      errorCount: 'The file contains 1 error',
      fixHeading: 'Fix the error before uploading the file again'
    })
  })

  test('Should count more than one error', () => {
    expect(
      uploadPage({ upload, relativeYear: 2026, errors: ['One', 'Two'] })
    ).toMatchObject({
      errorCount: 'The file contains 2 errors',
      fixHeading: 'Fix the errors before uploading the file again'
    })
  })
})

describe('#showUploadPage', () => {
  test('Should show the page for the year in the session', () => {
    expect(
      showUploadPage({ upload, ...year, sessionRelativeYear: 2025 })
    ).toEqual({
      view: 'upload',
      viewModel: uploadPage({ upload, relativeYear: 2025 })
    })
  })
})

describe('#showFileTooBig', () => {
  test('Should say the file is too big, on the page for the year in the session', () => {
    expect(
      showFileTooBig({ upload, ...year, sessionRelativeYear: 2025 })
    ).toEqual({
      view: 'upload',
      viewModel: uploadPage({
        upload,
        relativeYear: 2025,
        errors: ['The CSV must be smaller than 50KB']
      })
    })
  })
})

describe('#submitUpload', () => {
  test('Should show the problems with the file itself first', () => {
    const result = submitUpload({
      upload,
      ...year,
      file: csvFile('Not, a, CSV', 'things.txt')
    })

    expect(result).toEqual({
      view: 'upload',
      viewModel: uploadPage({
        upload,
        relativeYear: 2026,
        errors: ['Your file must have the extension .csv']
      })
    })
  })

  test("Should show the problems with the file's contents", () => {
    const { view, viewModel } = submitUpload({
      upload,
      ...year,
      file: csvFile('Thing Ref,Thing Value\nTHING-1\n')
    })

    expect(view).toBe('upload')
    expect(viewModel.errors).toEqual([
      'Row 2 does not have a value for every column.'
    ])
  })

  test("Should go on to save the file's values for the year", () => {
    const result = submitUpload({
      upload,
      ...year,
      sessionRelativeYear: 2025,
      file: csvFile('Thing Ref,Thing Value\nTHING-1,1\nTHING-2, 2 \n')
    })

    expect(result).toEqual({
      view: 'uploading',
      viewModel: {
        pageTitle: 'Uploading file and validating data',
        processUrl: '/ThingsUpload/Process',
        successUrl: '/ThingsSaved',
        errorUrl: '/ThingsUpload/Errors',
        payload: JSON.stringify({
          name: 'things.csv',
          year: 2025,
          things: [
            { id: 'THING-1', value: '1' },
            { id: 'THING-2', value: ' 2 ' }
          ]
        })
      }
    })
  })
})

describe('#saveUpload', () => {
  const body = { things: [{ id: 'THING-1', value: '1' }] }
  let calculatorApi

  beforeEach(() => {
    calculatorApi = stubCalculatorApi()
  })

  test('Should save it as the user', async () => {
    const result = await saveUpload({
      upload,
      accessToken: 'user-token',
      body,
      calculatorApi
    })

    expect(calculatorApi.saveDefaultParameters).toHaveBeenCalledWith(
      'user-token',
      body
    )
    expect(result).toEqual({ statusCode: 204, session: {} })
  })

  test("Should keep the API's answer for the errors page when it's rejected", async () => {
    calculatorApi.saveDefaultParameters.mockResolvedValue({
      saved: false,
      body: 'the answer'
    })

    await expect(
      saveUpload({ upload, accessToken: 'user-token', body, calculatorApi })
    ).resolves.toEqual({
      statusCode: 400,
      session: { thingsUploadErrors: 'the answer' }
    })
  })

  test('Should refuse a body that is not what the uploading page sends', async () => {
    await expect(
      saveUpload({
        upload,
        accessToken: 'user-token',
        body: { other: true },
        calculatorApi
      })
    ).resolves.toEqual({ statusCode: 400, session: {} })
    expect(calculatorApi.saveDefaultParameters).not.toHaveBeenCalled()
  })
})

describe('#showUploadErrors', () => {
  test("Should show the API's messages, once", () => {
    const result = showUploadErrors({
      upload,
      ...year,
      savedAnswer: validationProblem({ Things: ['First', 'Second'] })
    })

    expect(result).toEqual({
      view: 'upload',
      viewModel: uploadPage({
        upload,
        relativeYear: 2026,
        errors: ['First', 'Second']
      }),
      session: { thingsUploadErrors: null }
    })
  })

  test.each([
    ['nothing', undefined],
    ['an answer that is not a validation problem', 'Something went wrong']
  ])('Should show the error page for %s', (_case, savedAnswer) => {
    expect(showUploadErrors({ upload, ...year, savedAnswer })).toEqual({
      redirect: '/StandardError',
      session: { thingsUploadErrors: null }
    })
  })
})

describe('#showConfirmation', () => {
  test('Should say they are saved for the year', () => {
    expect(
      showConfirmation({ upload, ...year, sessionRelativeYear: 2025 })
    ).toEqual({
      view: 'saved',
      viewModel: {
        pageTitle: 'Things saved for 2025 to 2026',
        title: 'Things saved for 2025 to 2026',
        financialYear: '2025 to 2026',
        viewLink: '/Things',
        viewLinkText: 'View things'
      }
    })
  })
})
