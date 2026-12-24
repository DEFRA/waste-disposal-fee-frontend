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
})
