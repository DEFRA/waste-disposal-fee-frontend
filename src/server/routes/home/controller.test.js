import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signIn } from '#/test-helpers/sign-in.js'
import { fakeAccessToken } from '#/test-helpers/fake-entra-id.js'

describe('#homeController', () => {
  const calculatorApi = { getRelativeYears: vi.fn() }
  let server

  beforeAll(async () => {
    server = await createServer({
      calculatorApi,
      clock: () => new Date('2026-10-01T12:00:00Z')
    })
    await server.initialize()
  })

  beforeEach(() => {
    calculatorApi.getRelativeYears.mockReset()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test("Should show the financial years using the user's access token", async () => {
    const accessToken = fakeAccessToken()
    const { cookie } = await signIn(server, { accessToken })
    calculatorApi.getRelativeYears.mockResolvedValue([2025])

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    const $ = cheerio.load(result)
    expect(statusCode).toBe(statusCodes.ok)
    expect(calculatorApi.getRelativeYears).toHaveBeenCalledWith(accessToken)
    expect($('title').text().trim()).toBe(
      'Home - Calculate waste disposal fees'
    )
    expect(
      $('[data-testid="financial-years"] li')
        .map((_i, li) => $(li).text())
        .get()
    ).toEqual(['2026-27', '2025-26'])
  })

  test('Should show the problem with the service page when the Calculator API call fails', async () => {
    const { cookie } = await signIn(server)
    calculatorApi.getRelativeYears.mockRejectedValue(
      new Error('Calculator API GET /v1/RelativeYears failed (403 Forbidden)')
    )

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    expect(statusCode).toBe(statusCodes.internalServerError)
    expect(result).toEqual(
      expect.stringContaining('Sorry, there is a problem with the service')
    )
    expect(result).not.toEqual(expect.stringContaining('403 Forbidden'))
  })
})
