import { renderComponent } from '#/test-helpers/component-helpers.js'
import { linkByText, textOf, textsOf } from '#/test-helpers/html.js'

describe('Pagination Component', () => {
  const pageUrl = (page, size) => `/?page=${page}&pageSize=${size}`

  test('Should link to the pages around the current one', () => {
    const document = renderComponent('pagination', {
      pages: {
        previous: { href: pageUrl(1, 10) },
        next: { href: pageUrl(3, 10) },
        items: [
          { number: 1, href: pageUrl(1, 10), current: false },
          { number: 2, href: pageUrl(2, 10), current: true },
          { number: 3, href: pageUrl(3, 10), current: false },
          { ellipsis: true },
          { number: 124, href: pageUrl(124, 10), current: false }
        ]
      },
      total: 1234,
      start: 11,
      end: 20
    })
    const pagination = document.querySelector('nav[aria-label="Pagination"]')

    expect(
      textsOf(pagination.querySelectorAll('.govuk-pagination__item'))
    ).toEqual(['1', '2', '3', '⋯', '124'])
    expect(
      pagination.querySelector('[aria-current="page"]').getAttribute('href')
    ).toBe('/?page=2&pageSize=10')
    expect(linkByText(pagination, 'Previous page').getAttribute('href')).toBe(
      '/?page=1&pageSize=10'
    )
    expect(linkByText(pagination, 'Next page').getAttribute('href')).toBe(
      '/?page=3&pageSize=10'
    )
  })

  test('Should offer the other page sizes, showing the current one unlinked', () => {
    const document = renderComponent('pagination', {
      pageSizes: [
        { size: 10, current: true, href: pageUrl(1, 10) },
        { size: 25, current: false, href: pageUrl(1, 25) },
        { size: 50, current: false, href: pageUrl(1, 50) },
        { size: 100, current: false, href: pageUrl(1, 100) }
      ],
      total: 11,
      start: 1,
      end: 10
    })
    const pageSizes = [...document.querySelectorAll('div')].find((element) =>
      textOf(element).startsWith('Items per page:')
    )

    expect(textOf(pageSizes)).toBe('Items per page: 10 25 50 100')
    expect(linkByText(pageSizes, '10')).toBeUndefined()
    expect(
      [...pageSizes.querySelectorAll('a')].map((link) => [
        link.getAttribute('aria-label'),
        link.getAttribute('href')
      ])
    ).toEqual([
      ['Show 25 items per page', '/?page=1&pageSize=25'],
      ['Show 50 items per page', '/?page=1&pageSize=50'],
      ['Show 100 items per page', '/?page=1&pageSize=100']
    ])
  })

  test('Should show only the count for one result', () => {
    const document = renderComponent('pagination', {
      pages: null,
      pageSizes: null,
      total: 1,
      start: 1,
      end: 1
    })

    expect(document.querySelector('nav')).toBeNull()
    expect(textOf(document.body)).toBe('Showing 1 result')
  })

  test('Should show the count with thousands separators', () => {
    const document = renderComponent('pagination', {
      total: 1234,
      start: 1001,
      end: 1010
    })

    expect(textOf(document.body)).toBe(
      'Showing 1,001 to 1,010 of 1,234 results'
    )
  })
})
