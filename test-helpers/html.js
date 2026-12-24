import { JSDOM } from 'jsdom'

/**
 * @returns the page's document, to query as a user would see it
 */
export function parseHtml(html) {
  return new JSDOM(html).window.document
}

/**
 * @returns the element's text with its white space collapsed, as a browser
 * shows it
 */
export function textOf(element) {
  return element?.textContent.replace(/\s+/g, ' ').trim()
}

export function textsOf(elements) {
  return [...elements].map(textOf)
}

/**
 * @returns the link with exactly this text, or undefined
 */
export function linkByText(root, text) {
  return [...root.querySelectorAll('a')].find((link) => textOf(link) === text)
}

/**
 * @returns the heading with exactly this text, or undefined
 */
export function headingByText(root, text) {
  return [...root.querySelectorAll('h1, h2, h3, h4')].find(
    (heading) => textOf(heading) === text
  )
}
