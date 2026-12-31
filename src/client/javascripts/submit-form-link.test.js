// @vitest-environment jsdom
import { submitFormOnClick } from './submit-form-link.js'

describe('#submitFormOnClick', () => {
  let submitted

  beforeEach(() => {
    document.body.innerHTML = `
      <a id="retry-link" href="#retry" data-form="retry-form">Retry</a>
      <form id="retry-form" method="post" action="/RetryDraftBillingFile/12"></form>`
    submitted = vi.fn((event) => event.preventDefault())
    document.getElementById('retry-form').addEventListener('submit', submitted)
  })

  test('Should submit the form instead of following the link', () => {
    const link = document.getElementById('retry-link')
    submitFormOnClick(link)

    const click = new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true
    })
    link.dispatchEvent(click)

    expect(submitted).toHaveBeenCalledTimes(1)
    expect(click.defaultPrevented).toBe(true)
  })

  test('Should follow the link when the form is missing', () => {
    const link = document.getElementById('retry-link')
    link.dataset.form = 'no-such-form'
    submitFormOnClick(link)

    const click = new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true
    })
    link.dispatchEvent(click)

    expect(submitted).not.toHaveBeenCalled()
    expect(click.defaultPrevented).toBe(false)
  })
})
