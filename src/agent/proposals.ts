// Pure validation/normalization helpers for AI-proposed structured actions.
// The app-side openchat route does the DB reads/writes; these decide WHAT is valid.

import { Status, TaskRow, validDate, validStatus } from '../core/index.js'
import { prettyDay } from '../dates/index.js'
import { normalizeSlot } from '../core/index.js'
import { STATUS_ICON } from './status.js'

/** The user's wall-clock now: {day, "HH:MM"} computed from the client's UTC offset. */
export function userNow(tzOffsetMin: number | null): { day: string; hhmm: string } {
  const off = typeof tzOffsetMin === 'number' ? tzOffsetMin : 0
  const d = new Date(Date.now() - off * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { day: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, hhmm: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
}

export function slotEnd(slot: string): string {
  // point slot ('06:45', one-line task) ends at its own time, not midnight
  if (!slot.includes('-')) return slot.trim()
  return (slot.split('-')[1] || '00:00').trim()
}

/** Free-tier models write 'Failed'/'Done'/'Postponed' — normalize to the ledger's statuses. */
export function normalizeStatus(v: unknown): Status | null {
  if (typeof v !== 'string') return null
  const s = v.trim().toLowerCase().replace(/[_-]/g, ' ')
  if (/^(success|succeeded|done|completed|complete|went well|achieved|win)/.test(s)) return 'Success'
  if (/^(failure|failed|fail|skipped|skip|cancelled|canceled|didn t happen|did not happen|didn t finish|did not finish)/.test(s)) return 'Failure'
  if (/^(deferred|defer|postponed|postpone)/.test(s)) return 'Deferred'
  if (/^(todo|pending|not done)/.test(s)) return 'Todo'
  return validStatus(v) ? (v as Status) : null
}

/** Last-resort: read the outcome straight from the user's message for creates. */
export function sniffStatus(message: string): Status | null {
  if (/\b(failed|skipped|didn'?t happen|did not happen|didn'?t finish|did not finish)\b/i.test(message)) return 'Failure'
  if (/\b(deferr?ed|postponed)\b/i.test(message)) return 'Deferred'
  if (/\b(finish(ed)?|complet(ed|e)|done|success(ful)?|succeeded|went well)\b/i.test(message)) return 'Success'
  return null
}

export function numList(rows: TaskRow[]): string {
  return rows
    .slice(0, 8)
    .map((r, i) => `${i + 1}) ${r.time_slot} ${r.title} (${validStatus(r.status) ? r.status : 'Todo'})`)
    .join('\n')
}

export const mergeNotes = (cur: string | null, add: string | null): string | null =>
  add ? (cur ? (cur.includes(add) ? cur : `${cur}; ${add}`).slice(0, 300) : add.slice(0, 300)) : cur

/** The authoritative row list for the day in question, with past-slot markers. Pure given the rows. */
export function formatDayList(rows: TaskRow[], day: string, now: { day: string; hhmm: string }): string {
  if (!rows.length) return `CURRENT STATE (${day}, authoritative): nothing logged`
  const out = [`CURRENT STATE (${day}${day < now.day ? ', a past day' : day === now.day ? ', today' : ', a future day'}, authoritative): ${rows.length} tasks`]
  for (const r of rows) {
    const s = validStatus(r.status) ? r.status : 'Todo'
    const past = day === now.day && slotEnd(r.time_slot) <= now.hhmm
    out.push(
      `${r.time_slot} ${r.title} — ${STATUS_ICON[s]} ${s}${past && s === 'Todo' ? ' (past, still Todo)' : past ? ' (past)' : ''}${r.notes ? ` (notes: ${r.notes})` : ''}${r.reminder_at ? ' ⏰' : ''}`,
    )
  }
  return out.join('\n')
}

export type Proposal = {
  kind?: string
  day?: string | null
  time_slot?: string | null
  from_slot?: string | null
  title?: string | null
  status?: string | null
  notes?: string | null
  reason?: string | null
}

/** Normalize free-tier kind spellings ('update'/'add'/'remove') onto the canonical kinds. */
export function normalizeKind(kind: unknown): string {
  const k = String(kind || '')
  if (k === 'update' || k === 'status' || k === 'update_status') return 'update_status'
  if (k === 'add') return 'create'
  if (k === 'remove' || k === 'cancel') return 'delete'
  return k
}

/** Pure pre-validation of one proposal against the day's rows, before any DB write. */
export type Precheck =
  | { kind: 'update_status'; targetDay: string; status: Status; name: string; notes: string | null; slot: string | null; pastSlot: boolean }
  | { kind: 'create'; targetDay: string; status: Status | null; name: string; notes: string | null; slot: string; pastSlot: boolean }
  | { kind: 'move'; targetDay: string; name: string; notes: string | null; slot: string | null; fromSlot: string | null; pastSlot: boolean }
  | { kind: 'delete'; targetDay: string; name: string; notes: string | null; slot: string | null; fromSlot: string | null; pastSlot: boolean }
  | { kind: 'unresolved' }

export function precheckProposal(a: Proposal, refDay: string, now: { day: string; hhmm: string }): Precheck {
  const kind = normalizeKind(a.kind)
  const targetDay = a.day && validDate(a.day) ? a.day : refDay
  const status = normalizeStatus(a.status)
  const name = typeof a.title === 'string' ? a.title.trim().slice(0, 120) : ''
  const notes = typeof a.notes === 'string' ? a.notes.trim().slice(0, 120) || null : null
  const slot = normalizeSlot(a.time_slot)
  const fromSlot = normalizeSlot(a.from_slot)
  const pastSlot = a.reason === 'past-slot' && (targetDay < now.day || (targetDay === now.day && slotEnd(slot || '') <= now.hhmm))

  if (kind === 'update_status') {
    if (!status) return { kind: 'unresolved' }
    return { kind: 'update_status', targetDay, status, name, notes, slot, pastSlot }
  }
  if (kind === 'create') {
    if (!slot) return { kind: 'unresolved' }
    return { kind: 'create', targetDay, status, name, notes, slot, pastSlot }
  }
  if (kind === 'move' || kind === 'delete') {
    return { kind, targetDay, name, notes, slot, fromSlot, pastSlot }
  }
  return { kind: 'unresolved' }
}

export function emptyDayReply(day: string): string {
  return `Nothing logged on ${prettyDay(day)} yet — add tasks like "9-10: study ML" first.`
}
