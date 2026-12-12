export const STATUSES = ['Todo', 'Success', 'Failure', 'Deferred'] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_ICON: Record<Status, string> = { Todo: '⏳', Success: '✅', Failure: '❌', Deferred: '⏸' }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SLOT_RE = /^\d{2}:\d{2}-\d{2}:\d{2}$/

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function validSlot(value: unknown): value is string {
  if (typeof value !== 'string' || !SLOT_RE.test(value)) return false
  const [a, b] = value.split('-')
  const ah = Number(a!.slice(0, 2)) * 60 + Number(a!.slice(3))
  const bh = Number(b!.slice(0, 2)) * 60 + Number(b!.slice(3))
  return ah >= 0 && ah < 24 * 60 && bh > ah
}

export function validStatus(value: unknown): value is Status {
  return typeof value === 'string' && (STATUSES as readonly string[]).includes(value)
}

/** Normalize a loosely-typed time range ('9-10', '9:30–10', '09:00-10:30') into HH:MM-HH:MM. */
export function normalizeSlot(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const m = value.trim().match(/^(\d{1,2})(?::(\d{1,2}))?\s*[-–]\s*(\d{1,2})(?::(\d{1,2}))?$/)
  if (!m) return validSlot(value) ? value : null
  const to = (h: string, mm: string | undefined) => `${String(Number(h)).padStart(2, '0')}:${(mm || '00').padEnd(2, '0')}`
  const slot = `${to(m[1]!, m[2])}-${to(m[3]!, m[4])}`
  return validSlot(slot) ? slot : null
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
