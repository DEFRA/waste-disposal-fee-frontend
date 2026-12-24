export const pageSizes = [10, 25, 50, 100]

const defaultPage = 1
const defaultPageSize = pageSizes[0]

/**
 * @returns the page number from the query string, or the first page when
 * it's missing or isn't a whole number above 0
 */
export function parsePage(value) {
  const page = /^\d+$/.test(value ?? '') ? Number(value) : defaultPage
  return page > 0 ? page : defaultPage
}

/**
 * @returns the page size from the query string, or the default when it isn't
 * one of the sizes on offer
 */
export function parsePageSize(value) {
  const pageSize = Number(value)
  return pageSizes.includes(pageSize) ? pageSize : defaultPageSize
}

export function lastPage(total, pageSize) {
  return Math.ceil(total / pageSize)
}

/**
 * The page links to show, as in the GOV.UK pagination component: the first,
 * last, current and adjacent pages, with null for each gap shown as an
 * ellipsis. A gap of one page shows that page instead.
 */
export function pageNumbers({ page, totalPages }) {
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b)

  return pages.flatMap((number, index) => {
    const gap = number - (pages[index - 1] ?? number)

    if (gap === 2) {
      return [number - 1, number]
    }

    return gap > 2 ? [null, number] : [number]
  })
}

/**
 * The shared pagination component's parameters: the GOV.UK pagination links,
 * the page sizes and the results count.
 * @param pageUrl - gives the link to a page number at a page size
 */
export function paginationViewModel({ page, pageSize, total, pageUrl }) {
  const totalPages = lastPage(total, pageSize)
  const isPastTheEnd = page > totalPages

  return {
    pages:
      totalPages > 1
        ? pageLinks({ page, pageSize, totalPages, pageUrl })
        : null,
    pageSizes:
      total > Math.min(...pageSizes)
        ? pageSizes.map((size) => ({
            size,
            current: size === pageSize,
            href: pageUrl(1, size)
          }))
        : null,
    total,
    start: total === 0 || isPastTheEnd ? 0 : (page - 1) * pageSize + 1,
    end: isPastTheEnd ? 0 : Math.min(page * pageSize, total)
  }
}

function pageLinks({ page, pageSize, totalPages, pageUrl }) {
  return {
    classes: 'govuk-!-margin-bottom-0',
    previous: page > 1 ? { href: pageUrl(page - 1, pageSize) } : undefined,
    next: page < totalPages ? { href: pageUrl(page + 1, pageSize) } : undefined,
    items: pageNumbers({ page, totalPages }).map((number) =>
      number === null
        ? { ellipsis: true }
        : {
            number,
            href: pageUrl(number, pageSize),
            current: number === page
          }
    )
  }
}
