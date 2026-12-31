import { config } from '#/config/config.js'
import { getTraceId } from '@defra/hapi-tracing'
import { text } from 'node:stream/consumers'

import {
  calculatorRunNameExists,
  contentDispositionFileName,
  deleteCalculatorRun,
  downloadResultFile,
  getBillingDecisions,
  getCalculatorRun,
  getCalculatorRuns,
  getRunClassifications,
  getDefaultParameters,
  getLocalAuthorityDisposalCosts,
  getRelativeYears,
  hasDefaultParameters,
  hasLocalAuthorityDisposalCosts,
  saveDefaultParameters,
  saveLocalAuthorityDisposalCosts,
  setRunClassification,
  startCalculatorRun
} from '#/server/services/calculator-api.js'

const mockLoggerError = vi.fn()
vi.mock('#/server/common/helpers/logging/logger.js', () => ({
  createLogger: () => ({ error: (...args) => mockLoggerError(...args) })
}))

vi.mock('@defra/hapi-tracing', async (importOriginal) => {
  const tracing = await importOriginal()
  return {
    ...tracing,
    getTraceId: vi.fn(),
    withTraceId: (name, headers = {}) => {
      const traceId = getTraceId()
      return traceId ? { ...headers, [name]: traceId } : headers
    }
  }
})

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

describe('#calculatorApi', () => {
  const fetchSpy = vi.spyOn(global, 'fetch')

  beforeAll(() => {
    config.set('calculatorApi.baseUrl', 'https://calculator-api.test')
  })

  beforeEach(() => {
    fetchSpy.mockReset()
    mockLoggerError.mockReset()
  })

  afterAll(() => {
    fetchSpy.mockRestore()
  })

  test('Should say why the API could not be reached', async () => {
    fetchSpy.mockRejectedValueOnce(
      new TypeError('fetch failed', {
        cause: { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }
      })
    )

    await expect(hasDefaultParameters('user-token', 2026)).rejects.toThrow(
      'Calculator API /v1/defaultParameterSetting/2026 could not be reached (fetch failed: DEPTH_ZERO_SELF_SIGNED_CERT)'
    )
  })

  describe('When the API is slow', () => {
    // Waits for fetch's signal to abort, like a real request to an API that never answers
    const neverResponds = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason))
      })

    beforeEach(() => {
      config.set('outboundRequestTimeout', 10)
    })

    afterEach(() => {
      config.set('outboundRequestTimeout', 20000)
    })

    test('Should give up waiting for the API', async () => {
      fetchSpy.mockImplementationOnce(neverResponds)

      await expect(hasDefaultParameters('user-token', 2026)).rejects.toThrow(
        'Calculator API /v1/defaultParameterSetting/2026 could not be reached (no response within 10 ms)'
      )
    })
  })

  test("Should pass on CDP's request ID", async () => {
    getTraceId.mockReturnValue('trace-123')
    fetchSpy.mockResolvedValueOnce(jsonResponse([]))

    await hasDefaultParameters('user-token', 2026)

    expect(fetchSpy.mock.calls[0][1].headers['x-cdp-request-id']).toBe(
      'trace-123'
    )
  })

  describe('#getCalculatorRuns', () => {
    const query = {
      relativeYear: 2026,
      pageNumber: 2,
      pageSize: 25,
      sort: 'Oldest'
    }

    function runsPage(records) {
      return {
        records,
        totalRecords: 30,
        pageNumber: 2,
        pageSize: 25
      }
    }

    function run(fields) {
      return {
        runId: 101,
        runClassification: 'Initial',
        relativeYear: 2026,
        runName: 'April run',
        createdAt: '2026-04-02T09:05:00Z',
        createdBy: 'Test User',
        runStatus: 'Completed',
        ...fields
      }
    }

    test("Should ask for the year's page of runs in the chosen order", async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse(runsPage([])))

      await getCalculatorRuns('user-token', query)

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(
        'https://calculator-api.test/v1/calculatorRuns?relativeYear=2026&pageNumber=2&pageSize=25&sort=Oldest'
      )
      expect(request.headers.Authorization).toBe('Bearer user-token')
    })

    test('Should leave out a query value it is not given', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse(runsPage([])))

      await getCalculatorRuns('user-token', { ...query, sort: undefined })

      const [url] = fetchSpy.mock.calls[0]
      expect(url.searchParams.has('sort')).toBe(false)
    })

    test('Should return the page with its totals', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse(runsPage([run()])))

      const page = await getCalculatorRuns('user-token', query)

      expect(page).toEqual({
        records: [run({ createdAt: new Date(Date.UTC(2026, 3, 2, 9, 5)) })],
        totalRecords: 30,
        pageNumber: 2,
        pageSize: 25
      })
    })

    // Tests run in UTC, where an offset-less time reads as UTC anyway, so
    // these run in the image's zone.
    beforeEach(() => {
      vi.stubEnv('TZ', 'Europe/London')
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    test.each([
      [
        'without an offset, as UTC',
        '2026-07-01T09:05:00.123',
        '2026-07-01T09:05:00.123Z'
      ],
      ['in UTC', '2026-07-01T09:05:00Z', '2026-07-01T09:05:00.000Z'],
      [
        'with an offset',
        '2026-07-01T10:05:00+01:00',
        '2026-07-01T09:05:00.000Z'
      ]
    ])(
      'Should read a run created time %s',
      async (_case, createdAt, expected) => {
        fetchSpy.mockResolvedValueOnce(
          jsonResponse(runsPage([run({ createdAt })]))
        )

        const page = await getCalculatorRuns('user-token', query)

        expect(page.records[0].createdAt.toISOString()).toBe(expected)
      }
    )

    test('Should give an empty page, and log why, when the API answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({}, 500))

      await expect(getCalculatorRuns('user-token', query)).resolves.toEqual({
        records: [],
        totalRecords: 0,
        pageNumber: 2,
        pageSize: 25
      })
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining(
          'Calculator API GET /v1/calculatorRuns failed (500'
        )
      )
    })
  })

  describe.each([
    {
      name: 'hasDefaultParameters',
      hasList: hasDefaultParameters,
      path: '/v1/defaultParameterSetting/2026'
    },
    {
      name: 'hasLocalAuthorityDisposalCosts',
      hasList: hasLocalAuthorityDisposalCosts,
      path: '/v1/lapcapData/2026'
    }
  ])('#$name', ({ hasList, path }) => {
    test("Should ask for the year's list as the user", async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([]))

      await hasList('user-token', 2026)

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(`https://calculator-api.test${path}`)
      expect(request.headers.Authorization).toBe('Bearer user-token')
    })

    test('Should say yes when the year has a list', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([{ parameterValue: 1 }]))

      await expect(hasList('user-token', 2026)).resolves.toBe(true)
    })

    test('Should say no when the list is empty', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([]))

      await expect(hasList('user-token', 2026)).resolves.toBe(false)
    })

    test.each([400, 401, 403, 404, 500, 503])(
      'Should say no, and log why, when the API answers %i',
      async (status) => {
        fetchSpy.mockResolvedValueOnce(jsonResponse({}, status))

        await expect(hasList('user-token', 2026)).resolves.toBe(false)
        expect(mockLoggerError).toHaveBeenCalledWith(
          expect.stringContaining(
            `Calculator API GET ${path} failed (${status}`
          )
        )
      }
    )
  })

  describe('#getDefaultParameters', () => {
    function parameter(fields) {
      return {
        id: 1,
        relativeYear: 2026,
        effectiveFrom: '2026-11-26T16:18:00',
        effectiveTo: null,
        createdBy: 'Test User',
        createdAt: '2026-11-26T16:18:00',
        defaultParameterSettingMasterId: 7,
        parameterUniqueRef: 'COMC-AL',
        parameterType: 'Communication costs by material',
        parameterCategory: 'Aluminium',
        parameterValue: '2870.000',
        ...fields
      }
    }

    test("Should ask for the year's parameters as the user", async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([parameter()]))

      await getDefaultParameters('user-token', 2026)

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(
        'https://calculator-api.test/v1/defaultParameterSetting/2026'
      )
      expect(request.headers.Authorization).toBe('Bearer user-token')
    })

    test('Should return the parameters, reading createdAt as UTC', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([parameter()]))

      const parameters = await getDefaultParameters('user-token', 2026)

      expect(parameters).toEqual([
        parameter({ createdAt: new Date(Date.UTC(2026, 10, 26, 16, 18)) })
      ])
    })

    test.each([400, 404, 500])(
      'Should return null, and log why, when the API answers %i',
      async (status) => {
        fetchSpy.mockResolvedValueOnce(jsonResponse('No data', status))

        await expect(getDefaultParameters('user-token', 2026)).resolves.toBe(
          null
        )
        expect(mockLoggerError).toHaveBeenCalledWith(
          expect.stringContaining(
            `Calculator API GET /v1/defaultParameterSetting/2026 failed (${status}`
          )
        )
      }
    )
  })

  describe('#saveDefaultParameters', () => {
    const request = {
      filename: 'parameters.csv',
      relativeYear: 2026,
      parameters: [{ id: 'COMC-AL', value: '£2,870.00' }]
    }

    test('Should send the parameters as JSON, as the user', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }))

      await saveDefaultParameters('user-token', request)

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(
        'https://calculator-api.test/v1/defaultParameterSetting'
      )
      expect(sent.method).toBe('PUT')
      expect(sent.headers.Authorization).toBe('Bearer user-token')
      expect(sent.headers['Content-Type']).toBe('application/json')
      expect(JSON.parse(sent.body)).toEqual(request)
    })

    test('Should say it saved when the API answers with success', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }))

      await expect(
        saveDefaultParameters('user-token', request)
      ).resolves.toEqual({ saved: true })
    })

    test("Should return the API's answer, and log why, when the API rejects them", async () => {
      const problem = {
        type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
        errors: {}
      }
      fetchSpy.mockResolvedValueOnce(jsonResponse(problem, 400))

      await expect(
        saveDefaultParameters('user-token', request)
      ).resolves.toEqual({ saved: false, body: JSON.stringify(problem) })
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining(
          'Calculator API PUT /v1/defaultParameterSetting failed (400'
        )
      )
    })

    test('Should say why the API could not be reached', async () => {
      fetchSpy.mockRejectedValueOnce(
        new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } })
      )

      await expect(
        saveDefaultParameters('user-token', request)
      ).rejects.toThrow(
        'Calculator API /v1/defaultParameterSetting could not be reached (fetch failed: ECONNREFUSED)'
      )
    })
  })

  describe('#getLocalAuthorityDisposalCosts', () => {
    const cost = {
      id: 1,
      relativeYear: 2026,
      createdBy: 'Test User',
      createdAt: '2026-11-26T16:20:00',
      effectiveFrom: '2026-11-26T16:20:00',
      lapcapDataMasterId: 7,
      lapcapTempUniqueRef: 'ENG-AL',
      country: 'England',
      material: 'Aluminium',
      totalCost: 5000.5
    }

    test("Should ask for the year's costs as the user, reading createdAt as UTC", async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([cost]))

      const costs = await getLocalAuthorityDisposalCosts('user-token', 2026)

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/lapcapData/2026')
      expect(request.headers.Authorization).toBe('Bearer user-token')
      expect(costs).toEqual([
        { ...cost, createdAt: new Date(Date.UTC(2026, 10, 26, 16, 20)) }
      ])
    })

    test('Should return null when the API answers with an error status', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse('No data', 404))

      await expect(
        getLocalAuthorityDisposalCosts('user-token', 2026)
      ).resolves.toBe(null)
    })
  })

  describe('#getRelativeYears', () => {
    test('Should ask for the relative years as the user', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse([2025, 2026]))

      const relativeYears = await getRelativeYears('user-token')

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/RelativeYears')
      expect(request.headers.Authorization).toBe('Bearer user-token')
      expect(relativeYears).toEqual([2025, 2026])
    })

    test('Should give no years, and log why, when the API answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({}, 500))

      await expect(getRelativeYears('user-token')).resolves.toEqual([])
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.stringContaining(
          'Calculator API GET /v1/RelativeYears failed (500'
        )
      )
    })
  })

  describe('#saveLocalAuthorityDisposalCosts', () => {
    const request = {
      filename: 'costs.csv',
      relativeYear: 2026,
      values: [
        { country: 'England', material: 'Glass', totalCost: '1000.50' },
        {
          country: 'Wales',
          material: 'Wood',
          totalCost: '12345678901234567890.123456789'
        }
      ]
    }

    test('Should send each total cost as a JSON number with exactly its digits', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }))

      await expect(
        saveLocalAuthorityDisposalCosts('user-token', request)
      ).resolves.toEqual({ saved: true })

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/lapcapData')
      expect(sent.method).toBe('PUT')
      expect(sent.headers.Authorization).toBe('Bearer user-token')
      expect(sent.body).toBe(
        '{"filename":"costs.csv","relativeYear":2026,"values":[' +
          '{"country":"England","material":"Glass","totalCost":1000.50},' +
          '{"country":"Wales","material":"Wood","totalCost":12345678901234567890.123456789}]}'
      )
    })
  })

  describe('#calculatorRunNameExists', () => {
    test('Should look for the name among every run, deleted ones included', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({ totalRecords: 1 }))

      await expect(
        calculatorRunNameExists('user-token', 'June run')
      ).resolves.toBe(true)

      const [url, request] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(
        'https://calculator-api.test/v1/calculatorRuns?runName=June+run&includeDeleted=true&pageSize=1'
      )
      expect(request.headers.Authorization).toBe('Bearer user-token')
    })

    test('Should say the name is free when no run has it', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({ totalRecords: 0 }))

      await expect(
        calculatorRunNameExists('user-token', 'June run')
      ).resolves.toBe(false)
    })

    test('Should throw, with what the API said, when it answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(new Response('Broken', { status: 500 }))

      await expect(
        calculatorRunNameExists('user-token', 'June run')
      ).rejects.toThrow(
        'Calculator API GET /v1/calculatorRuns failed (500 ): Broken'
      )
    })
  })

  describe('#startCalculatorRun', () => {
    const request = {
      calculatorRunName: 'June run',
      relativeYear: 2026,
      createdBy: 'A User'
    }

    test('Should start the run as the user', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 202 }))

      await expect(startCalculatorRun('user-token', request)).resolves.toEqual({
        started: true
      })

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/calculatorRun')
      expect(sent.method).toBe('POST')
      expect(sent.headers.Authorization).toBe('Bearer user-token')
      expect(sent.headers['Content-Type']).toBe('application/json')
      expect(JSON.parse(sent.body)).toEqual(request)
    })

    test.each([
      [
        'its message',
        JSON.stringify({ message: 'The calculator is busy' }),
        'The calculator is busy'
      ],
      [
        'the .NET words when it has no message',
        '{}',
        'An error occurred. Please try again.'
      ],
      [
        'the .NET words when its answer is not JSON',
        'Busy',
        'Unable to process the error response.'
      ]
    ])('Should give a refusal (422) with %s', async (_, body, message) => {
      fetchSpy.mockResolvedValueOnce(new Response(body, { status: 422 }))

      await expect(startCalculatorRun('user-token', request)).resolves.toEqual({
        started: false,
        message
      })
    })

    test('Should give a failed dependency (424) with its text', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('No data for the year', { status: 424 })
      )

      await expect(startCalculatorRun('user-token', request)).resolves.toEqual({
        started: false,
        message: 'No data for the year'
      })
    })

    test.each([200, 400, 500])(
      'Should throw when the API answers %i',
      async (status) => {
        fetchSpy.mockResolvedValueOnce(new Response(null, { status }))

        await expect(startCalculatorRun('user-token', request)).rejects.toThrow(
          `Calculator API POST /v1/calculatorRun failed (${status}`
        )
      }
    )
  })

  const apiRun = {
    runId: 12,
    runClassification: 'Initial',
    relativeYear: 2026,
    runName: 'June run',
    createdAt: '2026-06-01T10:00:00',
    createdBy: 'A User',
    updatedAt: '2026-06-02T10:00:00Z',
    runStatus: 'ShareBillingFile',
    billingFile: {
      isLatest: true,
      isShared: false,
      createdAt: '2026-06-03T10:00:00',
      sharedAt: null
    }
  }

  describe('#getCalculatorRun', () => {
    test('Should give the run with its timestamps as UTC dates', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse(apiRun))

      const run = await getCalculatorRun('user-token', 12)

      expect(fetchSpy.mock.calls[0][0].href).toBe(
        'https://calculator-api.test/v1/calculatorRuns/12'
      )
      expect(run).toEqual({
        ...apiRun,
        createdAt: new Date('2026-06-01T10:00:00Z'),
        updatedAt: new Date('2026-06-02T10:00:00Z'),
        billingFile: {
          ...apiRun.billingFile,
          createdAt: new Date('2026-06-03T10:00:00Z'),
          sharedAt: null
        }
      })
    })

    test('Should keep a run without an update or a billing file', async () => {
      fetchSpy.mockResolvedValueOnce(
        jsonResponse({ ...apiRun, updatedAt: null, billingFile: null })
      )

      await expect(getCalculatorRun('user-token', 12)).resolves.toMatchObject({
        updatedAt: null,
        billingFile: null
      })
    })

    test('Should give null when the API answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({}, 404))

      await expect(getCalculatorRun('user-token', 12)).resolves.toBeNull()
    })
  })

  describe('#getBillingDecisions', () => {
    test("Should give the run's totals from one record", async () => {
      fetchSpy.mockResolvedValueOnce(
        jsonResponse({
          totalAcceptedRecords: 1,
          totalRejectedRecords: 2,
          totalNoActionRecords: 3,
          totalPendingRecords: 4,
          records: [{}]
        })
      )

      await expect(getBillingDecisions('user-token', 12)).resolves.toEqual({
        accepted: 1,
        rejected: 2,
        noAction: 3,
        pending: 4
      })

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe(
        'https://calculator-api.test/v1/producerBillingInstructions/12'
      )
      expect(sent.method).toBe('POST')
      expect(JSON.parse(sent.body)).toEqual({
        searchQuery: {},
        pageNumber: 1,
        pageSize: 1
      })
    })

    test('Should throw when the API answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({}, 500))

      await expect(getBillingDecisions('user-token', 12)).rejects.toThrow(
        'Calculator API POST /v1/producerBillingInstructions/12 failed (500'
      )
    })
  })

  describe('#getRunClassifications', () => {
    test("Should give the run's classifications and the year's classified runs", async () => {
      fetchSpy.mockResolvedValueOnce(
        jsonResponse({
          relativeYear: 2026,
          classifications: ['Test', 'Initial'],
          classifiedRuns: [apiRun]
        })
      )

      const response = await getRunClassifications('user-token', 12)

      expect(fetchSpy.mock.calls[0][0].href).toBe(
        'https://calculator-api.test/v1/calculatorRuns/12/classifications'
      )
      expect(response.classifications).toEqual(['Test', 'Initial'])
      expect(response.classifiedRuns[0].updatedAt).toEqual(
        new Date('2026-06-02T10:00:00Z')
      )
    })

    test('Should give null when the API answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(jsonResponse({}, 500))

      await expect(getRunClassifications('user-token', 12)).resolves.toBeNull()
    })
  })

  describe('#setRunClassification', () => {
    test('Should change the classification as the user', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 200 }))

      await expect(
        setRunClassification('user-token', {
          runId: 12,
          classification: 'Test'
        })
      ).resolves.toBe(true)

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v2/calculatorRuns')
      expect(sent.method).toBe('PUT')
      expect(JSON.parse(sent.body)).toEqual({
        runId: 12,
        classification: 'Test'
      })
    })

    test('Should say it failed, and log what the API said', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('Run 12 has changed', { status: 422 })
      )

      await expect(
        setRunClassification('user-token', {
          runId: 12,
          classification: 'Test'
        })
      ).resolves.toBe(false)
      expect(mockLoggerError).toHaveBeenCalledWith(
        'Calculator API PUT /v2/calculatorRuns failed (422 ): Run 12 has changed'
      )
    })
  })

  describe('#deleteCalculatorRun', () => {
    test('Should delete the run as the user', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 200 }))

      await deleteCalculatorRun('user-token', 12)

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/calculatorRuns/12')
      expect(sent.method).toBe('DELETE')
      expect(sent.headers.Authorization).toBe('Bearer user-token')
      expect(sent.body).toBeUndefined()
    })

    test('Should throw, with what the API said, when it answers with an error', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('Its billing file has been shared', { status: 422 })
      )

      await expect(deleteCalculatorRun('user-token', 12)).rejects.toThrow(
        'Calculator API DELETE /v1/calculatorRuns/12 failed (422 ): Its billing file has been shared'
      )
    })
  })

  describe('#downloadResultFile', () => {
    test("Should give the file with the API's name and type", async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('a,b\n1,2\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition':
              'attachment; filename="12-June run_Results File_20260601.csv"'
          }
        })
      )

      const file = await downloadResultFile('user-token', 12)

      const [url, sent] = fetchSpy.mock.calls[0]
      expect(url.href).toBe('https://calculator-api.test/v1/DownloadResult/12')
      expect(sent.headers.Authorization).toBe('Bearer user-token')
      expect(file.fileName).toBe('12-June run_Results File_20260601.csv')
      expect(file.contentType).toBe('text/csv')
      await expect(text(file.body)).resolves.toBe('a,b\n1,2\n')
    })

    test('Should name the file Result_{runId}.csv when the API gives no name', async () => {
      fetchSpy.mockResolvedValueOnce(new Response('', { status: 200 }))

      const file = await downloadResultFile('user-token', 12)

      expect(file.fileName).toBe('Result_12.csv')
    })

    test('Should give an empty file as a stream of bytes, which hapi can send', async () => {
      fetchSpy.mockResolvedValueOnce(new Response(null, { status: 200 }))

      const file = await downloadResultFile('user-token', 12)

      expect(file.body.readableObjectMode).toBe(false)
      await expect(text(file.body)).resolves.toBe('')
    })

    test("Should give the API's file as a stream of bytes", async () => {
      fetchSpy.mockResolvedValueOnce(new Response('a,b', { status: 200 }))

      const file = await downloadResultFile('user-token', 12)

      expect(file.body.readableObjectMode).toBe(false)
    })

    test.each([204, 404, 500])(
      'Should throw when the API answers %i',
      async (status) => {
        fetchSpy.mockResolvedValueOnce(new Response(null, { status }))

        await expect(downloadResultFile('user-token', 12)).rejects.toThrow(
          `Calculator API GET /v1/DownloadResult/12 failed (${status}`
        )
      }
    )
  })

  describe('#contentDispositionFileName', () => {
    test.each([
      ['attachment; filename=results.csv', 'results.csv'],
      ['attachment; filename="June run.csv"', 'June run.csv'],
      ["attachment; filename='June run.csv'", 'June run.csv'],
      ["attachment; filename*=UTF-8''June%20run.csv", 'June run.csv'],
      [
        "attachment; filename=plain.csv; filename*=UTF-8''other.csv",
        'plain.csv'
      ],
      ["attachment; filename*=UTF-8''bad%E0.csv", 'bad%E0.csv'],
      ['attachment', null],
      [null, null]
    ])('Should read %s as %s', (header, expected) => {
      expect(contentDispositionFileName(header)).toBe(expected)
    })
  })
})
