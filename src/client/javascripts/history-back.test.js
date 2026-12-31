// @vitest-environment jsdom
import { goBackOnClick } from './history-back.js'

describe('#goBackOnClick', () => {
  let link

  beforeEach(() => {
    document.body.innerHTML = '<a href="/">Try again</a>'
    link = document.querySelector('a')
  })

  function click() {
    const event = new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true
    })
    link.dispatchEvent(event)
    return event
  }

  test('Should go back when there is a previous page', () => {
    const history = { length: 2, back: vi.fn() }
    goBackOnClick(link, history)

    expect(click().defaultPrevented).toBe(true)
    expect(history.back).toHaveBeenCalledTimes(1)
  })

  test('Should follow the link when there is no previous page', () => {
    const history = { length: 1, back: vi.fn() }
    goBackOnClick(link, history)

    expect(click().defaultPrevented).toBe(false)
    expect(history.back).not.toHaveBeenCalled()
  })
})
