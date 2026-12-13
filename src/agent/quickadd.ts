// Deterministic quick-add and recurring-phrase parsers (fast path, no AI).
// The app route performs the DB inserts; these decide whether the message IS a
// quick-add/recurring phrase and what to create.

import { pointFromToken, slotFromTokens } from '../core/index.js'

const TOK = String.raw`(\d{1,2}(?::\d{2})?|\d{3,4})`
const WEEKDAY_TAIL =
  String.raw`(every\s*day|everyday|daily|weekdays|every\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat))`

export type QuickCreate = { title: string; slot: string }

/** A title is only ever words (no digits) — keeps point parsing from eating ranges like 'gym 18-19'. */
const cleanTitle = (t: string) => {
  const c = t.trim().replace(/[.!,?]+$/, '')
  return /^[A-Za-z][A-Za-z0-9' ]*$/.test(c) && !/\d/.test(c) ? c : ''
}

/** 'add gym 18-19' / '9 to 930 gym' / '9:30-10 bf' / 'wake up 645' / 'call mom 9:17' -> { title, slot }; null when not a quick-add. */
export function parseQuickCreate(text: string): QuickCreate | null {
  let m = new RegExp(String.raw`^(?:add|log)\s+(.+?)\s+` + TOK + String.raw`\s*-\s*` + TOK + String.raw`\s*$`, 'i').exec(text.trim())
  let title = m ? m[1].trim() : ''
  let slot = m ? slotFromTokens(m[2], m[3]) : null
  // slot first with a short bare title
  if (!slot) {
    m = new RegExp(String.raw`^` + TOK + String.raw`\s*(?:to|-|–)\s*` + TOK + String.raw`\s*[,:-]?\s*([A-Za-z][A-Za-z0-9' ]*)$`, 'i').exec(text.trim())
    const cand = m ? m[3].trim().replace(/[.!,?]+$/, '') : ''
    const notAction = (c: string) =>
      !/done|finish|complete|success|fail|skip|cancel|postpon|deferr|defer|todo|delete|move|journal|remind|stop|resume|\badd\b|\blog\b/i.test(c)
    if (m && cand && notAction(cand)) {
      title = cand
      slot = slotFromTokens(m[1], m[2])
    }
  }
  // trailing-time creates: 'brush 710-730' / 'wake up 645' / 'call mom 9:17' -> a one-line or ranged task
  if (!slot) {
    m = new RegExp(String.raw`^(.+?)\s+` + TOK + String.raw`\s*-\s*` + TOK + String.raw`\s*$`, 'i').exec(text.trim())
    if (m) {
      const cand = cleanTitle(m[1])
      const notAction = (c: string) =>
        !/done|finish|complete|success|fail|skip|cancel|postpon|deferr|defer|todo|delete|move|journal|remind|stop|resume|every|weekdays|daily|\badd\b|\blog\b/i.test(c)
      if (cand && notAction(cand) && cand.split(/\s+/).length <= 4) {
        title = cand
        slot = slotFromTokens(m[2], m[3])
      }
    }
  }
  if (!slot) {
    m = new RegExp(String.raw`^(?:add|log\s+)?(.+?)\s+` + TOK + String.raw`\s*$`, 'i').exec(text.trim())
    const cand = m ? cleanTitle(m[1]) : ''
    const notAction = (c: string) =>
      !/done|finish|complete|success|fail|skip|cancel|postpon|deferr|defer|todo|delete|move|journal|remind|stop|resume|every|weekdays|daily|\badd\b|\blog\b/i.test(c)
    if (m && cand && notAction(cand) && cand.split(/\s+/).length <= 4) {
      title = cand
      slot = pointFromToken(m[2])
    }
  }
  if (!slot || !title) return null
  return { title, slot }
}

export type RecurringPhrase = { title: string; slot: string; pattern: 'daily' | 'weekdays' | 'weekly'; weekday: number | null }

/** 'gym 18-19 every day' / 'study ML 9-10 weekdays' / 'clean 10-11 every sunday' / 'wake up 645 every day' -> template fields; else null. */
export function parseRecurringPhrase(message: string): RecurringPhrase | null {
  const m = new RegExp(
    String.raw`^(?:add\s+)?(.+?)\s+` + TOK + String.raw`(?:\s*-\s*(\d{1,2}(?::\d{2})?|\d{3,4}))?(?:\s+at)?\s+` + WEEKDAY_TAIL + String.raw`$`,
    'i',
  ).exec(message)
  if (!m) return null
  const title = m[1].trim()
  // a bare point slot is only a recurring time when it has explicit minutes ('645', '6:45') — never 'gym 9 every day'
  const explicitMinutes = /:/.test(m[2]) || /^\d{3,4}$/.test(m[2])
  const slot = m[3] ? slotFromTokens(m[2], m[3]) : explicitMinutes ? pointFromToken(m[2]) : null
  if (!slot) return null
  let pattern: RecurringPhrase['pattern']
  let weekday: number | null = null
  const tail = m[4].toLowerCase().replace(/\s+/g, ' ')
  if (/^(every\s*day|everyday|daily)$/.test(tail)) pattern = 'daily'
  else if (tail === 'weekdays') pattern = 'weekdays'
  else {
    pattern = 'weekly'
    // short names + includes(), exactly like the app: 'every tues' -> 'tue' -> 2
    const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    weekday = names.findIndex((n) => tail.includes(n))
    if (weekday < 0) return null
  }
  return { title, slot, pattern, weekday }
}
