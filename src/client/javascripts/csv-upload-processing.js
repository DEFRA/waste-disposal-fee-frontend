/**
 * The uploading page sends the uploaded file's values to be saved, then goes
 * to the confirmation page, or to the errors page if anything went wrong.
 * A redirect means the save didn't happen, such as when the session has
 * expired, so it counts as an error.
 * @param {HTMLElement} element - with the page's data- attributes
 * @param {{ fetch: typeof fetch, navigate: (url: string) => void }} browser
 */
export async function sendUpload(element, { fetch, navigate }) {
  const { processUrl, successUrl, errorUrl, csrfToken, payload } =
    element.dataset

  try {
    const response = await fetch(processUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-CSRF-Token': csrfToken
      },
      body: payload,
      redirect: 'error'
    })

    navigate(response.ok ? successUrl : errorUrl)
  } catch {
    navigate(errorUrl)
  }
}

const processingElement = document.querySelector(
  '[data-module="app-csv-upload-processing"]'
)

if (processingElement) {
  await sendUpload(processingElement, {
    fetch: (...args) => window.fetch(...args),
    navigate: (url) => window.location.assign(url)
  })
}
