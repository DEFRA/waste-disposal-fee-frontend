import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { signIn } from '#/test-helpers/sign-in.js'
import { linkByText, parseHtml, textOf } from '#/test-helpers/html.js'

describe('#standardError', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should say there is a problem, with a link back to the home page', async () => {
    const { cookie } = await signIn(server)

    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/StandardError',
      headers: { cookie }
    })
    const document = parseHtml(result)

    expect(statusCode).toBe(statusCodes.ok)
    expect(document.title).toBe('Calculate waste disposal fees')
    expect(textOf(document.querySelector('h1'))).toBe(
      'Sorry, there is a problem with the service'
    )
    expect(textOf(document.querySelector('main'))).toContain('Try again later.')
    expect(linkByText(document, 'Back').getAttribute('href')).toBe('/')
  })
})
