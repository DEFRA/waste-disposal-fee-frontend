/**
 * Makes a link go back to the previous page, when there is one, such as
 * Try again on the download error page, which goes back to the page the
 * download was from. Without JavaScript, or with no previous page, the link
 * goes where it says.
 * @param {HTMLAnchorElement} link
 * @param {History} history
 */
export function goBackOnClick(link, history = window.history) {
  link.addEventListener('click', (event) => {
    if (history.length > 1) {
      event.preventDefault()
      history.back()
    }
  })
}

// The link is a GOV.UK button, which has its own data-module
for (const link of document.querySelectorAll('[data-app-history-back]')) {
  goBackOnClick(link)
}
