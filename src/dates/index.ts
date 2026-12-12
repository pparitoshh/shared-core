// Local-time date keys and week math. Days are 'YYYY-MM-DD' strings built from
// local time — never toISOString (that is UTC).

/** Day keys are built from local time, never toISOString (that is UTC). */
export function localDate(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Shift a day key by n days. */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return localDate(dt)
}

/** '2026-12-12' -> 'Sat 12 Dec' (short, local). */
export function prettyDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Monday of the week containing `day` (weeks start Monday). */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const back = (dt.getDay() + 6) % 7 // Mon=0 .. Sun=6
  return shiftDay(day, -back)
}

/** '2026-12-07' -> '7 – 13 Dec' (short range, same month collapses the start). */
export function prettyWeekRange(start: string): string {
  const end = shiftDay(start, 6)
  const [, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const sameMonth = sm === em && sameYear(start, end)
  const from = sameMonth
    ? String(sd)
    : new Date(Number(start.slice(0, 4)), sm - 1, sd).toLocaleDateString('en-GB', opts)
  const to = new Date(ey, em - 1, ed).toLocaleDateString('en-GB', opts)
  return `${from} – ${to}`
}

function sameYear(a: string, b: string): boolean {
  return a.slice(0, 4) === b.slice(0, 4)
}

/** The year of the week range end, for the week header. */
export function prettyWeekYear(start: string): string {
  const end = shiftDay(start, 6)
  return new Date(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8))).toLocaleDateString('en-GB', { year: 'numeric' })
}

/** Weekday of a day key: 0=Sunday..6=Saturday (matches JS Date.getDay()). */
export function dayWeekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}
