import { renderComponent } from '#/test-helpers/component-helpers.js'

describe('CSRF field Component', () => {
  test('Should render a hidden crumb field with the token', () => {
    const document = renderComponent('csrf-field', { token: 'abc123' })
    const input = document.querySelector('input[name="crumb"]')

    expect(input.type).toBe('hidden')
    expect(input.value).toBe('abc123')
  })
})
