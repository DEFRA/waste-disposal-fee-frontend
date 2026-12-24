import { renderComponent } from '#/test-helpers/component-helpers.js'
import { headingByText } from '#/test-helpers/html.js'

describe('Tile Component', () => {
  test('Should show its content in the tile', () => {
    const document = renderComponent(
      'tile',
      undefined,
      '<h3 class="govuk-heading-m">Default parameters</h3>'
    )

    const heading = headingByText(document, 'Default parameters')
    expect(heading.parentElement.className).toBe('tile')
  })

  test('Should take an id, for QA tests to find it by', () => {
    const document = renderComponent(
      'tile',
      { id: 'default-parameters-tile' },
      '<h3 class="govuk-heading-m">Default parameters</h3>'
    )

    expect(document.querySelector('.tile').id).toBe('default-parameters-tile')
  })
})
