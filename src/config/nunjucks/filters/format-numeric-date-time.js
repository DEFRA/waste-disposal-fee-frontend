const londonDateAndTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

/**
 * @returns the London date and time in numbers, e.g. "09.01.2026 at 09:05"
 */
export function formatNumericDateTime(time) {
  const parts = Object.fromEntries(
    londonDateAndTime
      .formatToParts(time)
      .map(({ type, value }) => [type, value])
  )

  return `${parts.day}.${parts.month}.${parts.year} at ${parts.hour}:${parts.minute}`
}
