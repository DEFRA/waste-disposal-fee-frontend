const londonDateAndTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

/**
 * @returns the London date and then the time, e.g. "1 July 2026 at 09:05",
 * or nothing when there's no time
 */
export function formatLongDateAtTime(time) {
  if (!time) {
    return ''
  }

  const parts = Object.fromEntries(
    londonDateAndTime
      .formatToParts(time)
      .map(({ type, value }) => [type, value])
  )

  return `${parts.day} ${parts.month} ${parts.year} at ${parts.hour}:${parts.minute}`
}
