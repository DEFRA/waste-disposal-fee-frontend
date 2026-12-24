import { renderComponent } from '#/test-helpers/component-helpers.js'
import { textOf } from '#/test-helpers/html.js'

describe('Heading Component', () => {
  test('Should show the heading', () => {
    const document = renderComponent('heading', { text: 'Services' })

    expect(textOf(document.querySelector('h1'))).toBe('Services')
  })

  test('Should show the caption under the heading', () => {
    const document = renderComponent('heading', {
      text: 'Services',
      caption: 'A page showing available services'
    })

    expect(textOf(document.querySelector('h1').nextElementSibling)).toBe(
      'A page showing available services'
    )
  })

  test('Should show no caption when there is none', () => {
    const document = renderComponent('heading', { text: 'Services' })

    expect(document.querySelector('h1').nextElementSibling).toBeNull()
  })
})
