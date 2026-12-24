import {
  lastPage,
  pageNumbers,
  paginationViewModel,
  parsePage,
  parsePageSize
} from './pagination.js'

describe('#pagination', () => {
  test.each([
    [undefined, 1],
    ['', 1],
    ['3', 3],
    ['0', 1],
    ['-2', 1],
    ['2.5', 1],
    ['abc', 1],
    ['3abc', 1]
  ])('Should read page %j as %i', (value, expected) => {
    expect(parsePage(value)).toBe(expected)
  })

  test.each([
    [undefined, 10],
    ['10', 10],
    ['25', 25],
    ['50', 50],
    ['100', 100],
    ['20', 10],
    ['abc', 10]
  ])('Should read page size %j as %i', (value, expected) => {
    expect(parsePageSize(value)).toBe(expected)
  })

  test.each([
    [0, 10, 0],
    [1, 10, 1],
    [10, 10, 1],
    [11, 10, 2]
  ])('%i results at %i a page make %i pages', (total, pageSize, expected) => {
    expect(lastPage(total, pageSize)).toBe(expected)
  })

  test.each([
    [1, 1, [1]],
    [1, 2, [1, 2]],
    [1, 3, [1, 2, 3]],
    [1, 10, [1, 2, null, 10]],
    [4, 10, [1, 2, 3, 4, 5, null, 10]],
    [5, 10, [1, null, 4, 5, 6, null, 10]],
    [10, 10, [1, null, 9, 10]]
  ])(
    'On page %i of %i, should link to pages %j',
    (page, totalPages, expected) => {
      expect(pageNumbers({ page, totalPages })).toEqual(expected)
    }
  )

  describe('#paginationViewModel', () => {
    const pageUrl = (page, size) => `/?page=${page}&pageSize=${size}`

    test('Should show only the count for one result', () => {
      expect(
        paginationViewModel({ page: 1, pageSize: 10, total: 1, pageUrl })
      ).toEqual({ pages: null, pageSizes: null, total: 1, start: 1, end: 1 })
    })

    test('Should show no page sizes for 10 results or fewer', () => {
      const pagination = paginationViewModel({
        page: 1,
        pageSize: 10,
        total: 10,
        pageUrl
      })

      expect(pagination.pageSizes).toBeNull()
      expect(pagination.pages).toBeNull()
    })

    test('Should link to the other pages and page sizes for more than 10 results', () => {
      expect(
        paginationViewModel({ page: 2, pageSize: 10, total: 25, pageUrl })
      ).toEqual({
        pages: {
          classes: 'govuk-!-margin-bottom-0',
          previous: { href: '/?page=1&pageSize=10' },
          next: { href: '/?page=3&pageSize=10' },
          items: [
            { number: 1, href: '/?page=1&pageSize=10', current: false },
            { number: 2, href: '/?page=2&pageSize=10', current: true },
            { number: 3, href: '/?page=3&pageSize=10', current: false }
          ]
        },
        pageSizes: [
          { size: 10, current: true, href: '/?page=1&pageSize=10' },
          { size: 25, current: false, href: '/?page=1&pageSize=25' },
          { size: 50, current: false, href: '/?page=1&pageSize=50' },
          { size: 100, current: false, href: '/?page=1&pageSize=100' }
        ],
        total: 25,
        start: 11,
        end: 20
      })
    })

    test('Should show an ellipsis for a gap of more than one page', () => {
      const { pages } = paginationViewModel({
        page: 1,
        pageSize: 10,
        total: 100,
        pageUrl
      })

      expect(pages.previous).toBeUndefined()
      expect(pages.items[2]).toEqual({ ellipsis: true })
    })

    test('Should have no next link on the last page', () => {
      const pagination = paginationViewModel({
        page: 3,
        pageSize: 10,
        total: 25,
        pageUrl
      })

      expect(pagination.pages.next).toBeUndefined()
      expect(pagination).toMatchObject({ start: 21, end: 25 })
    })

    test('Should count nothing past the end', () => {
      expect(
        paginationViewModel({ page: 4, pageSize: 10, total: 25, pageUrl })
      ).toMatchObject({ start: 0, end: 0 })
    })

    test('Should count nothing with no results', () => {
      expect(
        paginationViewModel({ page: 1, pageSize: 10, total: 0, pageUrl })
      ).toEqual({ pages: null, pageSizes: null, total: 0, start: 0, end: 0 })
    })
  })
})
