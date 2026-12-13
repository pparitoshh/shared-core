export const STATUSES = ['Todo', 'Success', 'Failure', 'Deferred'] as const
export type Status = (typeof STATUSES)[number]

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SLOT_RE = /^\d{2}:\d{2}-\d{2}:\d{2}$/
const POINT_RE = /^\d{2}:\d{2}$/

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function validSlot(value: unknown): value is string {
  if (typeof value !== 'string') return false
  // point slot: a single time '06:45' (one-line status tasks) is a valid slot too
  if (POINT_RE.test(value)) {
    const h = Number(value.slice(0, 2))
    const m = Number(value.slice(3))
    return h >= 0 && h <= 23 && m >= 0 && m <= 59
  }
  if (!SLOT_RE.test(value)) return false
  const [a, b] = value.split('-')
  const ah = Number(a!.slice(0, 2)) * 60 + Number(a!.slice(3))
  const bh = Number(b!.slice(0, 2)) * 60 + Number(b!.slice(3))
  return ah >= 0 && ah < 24 * 60 && bh > ah
}

export function validStatus(value: unknown): value is Status {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** One time token in any human form: '9', '09', '9:30', '930' (=9:30), '0930'. Returns null when invalid (h<=23, m<=59). */
export function parseTimeToken(tok: string): { h: number; m: number } | null {
  const t = tok.trim()
  let h: number, m: number
  const colon = t.match(/^(\d{1,2}):(\d{1,2})$/)
  if (colon) {
    h = Number(colon[1])
    m = Number(colon[2])
  } else if (/^\d{3}$/.test(t)) {
    h = Number(t.slice(0, 1))
    m = Number(t.slice(1))
  } else if (/^\d{4}$/.test(t)) {
    h = Number(t.slice(0, 2))
    m = Number(t.slice(2))
  } else if (/^\d{1,2}$/.test(t)) {
    h = Number(t)
    m = 0
  } else return null
  if (h > 23 || m > 59) return null
  return { h, m }
}

/** '9' + '930' -> '09:00-09:30'; null when either token or the order is invalid. */
export function slotFromTokens(a: string, b: string): string | null {
  const ta = parseTimeToken(a)
  const tb = parseTimeToken(b)
  if (!ta || !tb) return null
  const slot = `${pad(ta.h)}:${pad(ta.m)}-${pad(tb.h)}:${pad(tb.m)}`
  return validSlot(slot) ? slot : null
}

/** One time token -> a bare point slot '06:47' (no end); null when invalid. */
export function pointFromToken(tok: string): string | null {
  const t = parseTimeToken(tok)
  if (!t) return null
  return `${pad(t.h)}:${pad(t.m)}`
}

/** True for a point slot ('06:45', one-line status task), false for ranges. */
export function isPointSlot(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('-') && validSlot(value)
}

/** Normalize a loosely-typed time range ('9-10', '9:30–10', '09:00-10:30', '9-930') into HH:MM-HH:MM. */
export function normalizeSlot(value: unknown): string | null {
  if (typeof value !== 'string') return null
  // '9-10', '9:30-10', '9 to 930'-style compact ('930' = 9:30) all normalize here
  const m = value.trim().match(/^(\d{1,2}(?::\d{1,2})?|\d{3,4})\s*[-–]\s*(\d{1,2}(?::\d{1,2})?|\d{3,4})$/)
  if (m) return slotFromTokens(m[1], m[2])
  // single time token -> point slot: '647' / '6:47' / '06:47' -> '06:47'
  const p = value.trim().match(/^(\d{1,2}(?::\d{1,2})?|\d{3,4})$/)
  if (p) return pointFromToken(p[1])
  return validSlot(value) ? value : null
}

/** One task row as stored by the consuming apps (generic shape, no schema assumptions). */
export type TaskRow = {
  id: string
  user_id: string
  day: string
  time_slot: string
  title: string
  status: Status
  notes: string | null
  created_at: string
  created_from_recurring?: string | null
  reminder_at?: string | null
  notified?: boolean
}

/** Per-day counts for summary chips. */
export function summarize(rows: TaskRow[]): { total: number; Todo: number; Success: number; Failure: number; Deferred: number } {
  const s = { total: rows.length, Todo: 0, Success: 0, Failure: 0, Deferred: 0 }
  for (const r of rows) if (validStatus(r.status)) s[r.status]++
  return s
}
