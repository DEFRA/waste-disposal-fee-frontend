/**
 * Makes a link submit a form, such as the Retry link in an error summary,
 * which submits the same form as the page's Retry button. Without
 * JavaScript, the link goes to the button instead.
 * @param {HTMLAnchorElement} link - with data-form, the form's id
 */
export function submitFormOnClick(link) {
  link.addEventListener('click', (event) => {
    const form = document.getElementById(link.dataset.form)
    if (form) {
      event.preventDefault()
      form.requestSubmit()
    }
  })
}

for (const link of document.querySelectorAll(
  '[data-module="app-submit-form-link"]'
)) {
  submitFormOnClick(link)
}
