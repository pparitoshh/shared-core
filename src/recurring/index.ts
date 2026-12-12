// Recurring task pattern matching — the pure decision layer. The consuming app
// keeps all DB I/O (template reads, skip inserts, task upserts); this module
// only decides which templates match a day and what rows to materialize.

/** Weekday convention 0=Sunday..6=Saturday (matches JS Date.getDay()). */
export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export const PATTERNS = ['daily', 'weekdays', 'weekly'] as const
export type Pattern = (typeof PATTERNS)[number]

export function validPattern(value: unknown): value is Pattern {
  return typeof value === 'string' && (PATTERNS as readonly string[]).includes(value)
}

export function validWeekday(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 6
}

export type RecurringRow = {
  id: string
  user_id: string
  title: string
  time_slot: string
  notes: string | null
  pattern: Pattern
  weekday: number | null
  active: boolean
  created_at: string
}

import { dayWeekday } from '../dates/index.js'

/** Does this template match the given day's weekday? */
export function matchesDay(t: Pick<RecurringRow, 'pattern' | 'weekday'>, day: string): boolean {
  if (t.pattern === 'daily') return true
  const wd = dayWeekday(day)
  if (t.pattern === 'weekdays') return wd >= 1 && wd <= 5
  return t.weekday === wd
}

/** The subset of templates that fire on `day` (active + pattern match). */
export function matchingTemplates<T extends Pick<RecurringRow, 'pattern' | 'weekday' | 'active'>>(
  templates: T[],
  day: string,
): T[] {
  return templates.filter((t) => t.active !== false && matchesDay(t, day))
}

export type RecurringTaskRow = {
  user_id: string
  day: string
  time_slot: string
  title: string
  notes: string | null
  status: 'Todo'
  created_from_recurring: string
}

/**
 * Pure materialization plan: which task rows should be upserted for `day`.
 * `skippedIds` are the recurring ids explicitly deleted for that day (one-day
 * skip); the caller keeps all DB I/O, including the deduping unique index that
 * lets a manually filled slot win over these rows.
 */
export function buildRecurringRows(
  templates: RecurringRow[],
  day: string,
  userId: string,
  skippedIds: Iterable<string> = [],
  isSlotValid: (slot: string) => boolean,
): RecurringTaskRow[] {
  const skipped = new Set(skippedIds)
  return templates
    .filter((t) => !skipped.has(t.id) && isSlotValid(t.time_slot))
    .map((t) => ({
      user_id: userId,
      day,
      time_slot: t.time_slot,
      title: t.title,
      notes: t.notes,
      status: 'Todo' as const,
      created_from_recurring: t.id,
    }))
}
