import { renderComponent } from '#/test-helpers/component-helpers.js'
import { linkByText, textOf } from '#/test-helpers/html.js'

describe('User nav Component', () => {
  test('Should show the financial year, with a link to change it', () => {
    const document = renderComponent('user-nav', {
      financialYear: '2026 to 2027'
    })

    expect(textOf(document.body)).toBe(
      'Financial year 2026 to 2027 Change financial year'
    )
    expect(
      linkByText(document, 'Change financial year').getAttribute('href')
    ).toBe('/ChangeFinancialYear')
  })

  test('Should show a back link instead, when given one', () => {
    const document = renderComponent('user-nav', { backLink: '/' })

    expect(textOf(document.body)).toBe('Back')
    expect(linkByText(document, 'Back').getAttribute('href')).toBe('/')
  })

  test("Should show the back link's own text, when given one", () => {
    const document = renderComponent('user-nav', {
      backLink: '/',
      backLinkText: 'Return to dashboard'
    })

    expect(textOf(document.body)).toBe('Return to dashboard')
  })

  test('Should keep its row but show nothing, when given neither', () => {
    const document = renderComponent('user-nav', {})

    expect(textOf(document.body)).toBe('')
    expect(document.querySelector('.app-user-nav')).not.toBeNull()
  })
})
