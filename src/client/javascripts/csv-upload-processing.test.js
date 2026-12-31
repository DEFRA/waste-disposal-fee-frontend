// @vitest-environment jsdom
import { sendUpload } from './csv-upload-processing.js'

describe('#sendUpload', () => {
  const payload = JSON.stringify({
    filename: 'parameters.csv',
    relativeYear: 2026,
    parameters: [{ id: 'COMC-AL', value: '£2,870.00' }]
  })
  let element
  let navigate
  let fetch

  beforeEach(() => {
    document.body.innerHTML = `
      <div data-module="app-csv-upload-processing"
        data-process-url="/DefaultParametersUploadFile/Process"
        data-success-url="/DefaultParametersConfirmation"
        data-error-url="/DefaultParametersUploadFile/Errors"
        data-csrf-token="token-123"></div>`
    element = document.querySelector('[data-module]')
    element.dataset.payload = payload
    navigate = vi.fn()
    fetch = vi.fn()
  })

  test('Should send the values as JSON, with the CSRF token', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }))

    await sendUpload(element, { fetch, navigate })

    expect(fetch).toHaveBeenCalledWith('/DefaultParametersUploadFile/Process', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-CSRF-Token': 'token-123'
      },
      body: payload,
      redirect: 'error'
    })
  })

  test('Should go to the confirmation page when they are saved', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }))

    await sendUpload(element, { fetch, navigate })

    expect(navigate).toHaveBeenCalledWith('/DefaultParametersConfirmation')
  })

  test('Should go to the errors page when they are rejected', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 400 }))

    await sendUpload(element, { fetch, navigate })

    expect(navigate).toHaveBeenCalledWith('/DefaultParametersUploadFile/Errors')
  })

  test('Should go to the errors page when the request fails or is redirected', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await sendUpload(element, { fetch, navigate })

    expect(navigate).toHaveBeenCalledWith('/DefaultParametersUploadFile/Errors')
  })
})
