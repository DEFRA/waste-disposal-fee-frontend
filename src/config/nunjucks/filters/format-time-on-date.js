const londonTimeAndDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})

/**
 * @returns the London time and then the date, e.g. "09:05 on 1 July 2026"
 */
export function formatTimeOnDate(time) {
  const parts = Object.fromEntries(
    londonTimeAndDate
      .formatToParts(time)
      .map(({ type, value }) => [type, value])
  )

  return `${parts.hour}:${parts.minute} on ${parts.day} ${parts.month} ${parts.year}`
}
