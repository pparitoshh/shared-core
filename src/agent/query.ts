// Deterministic + AI query classification over a task ledger — pure layer.
// DB reads stay app-side: the app computes facts, this classifies and phrases.

import { askJSON } from '../ai/index.js'
import { BRAND } from '../brand.js'
import { TaskRow, validDate, validStatus } from '../core/index.js'
import { localDate, prettyDay, prettyWeekRange, shiftDay, weekStart } from '../dates/index.js'

export type QueryKind = 'daySummary' | 'leftToday' | 'weekGoing' | 'journalWeek'
export type Query = { kind: QueryKind; day: string }

const KINDS: readonly string[] = ['daySummary', 'leftToday', 'weekGoing', 'journalWeek']

export function dayFromText(text: string, today: string): string {
  const t = text.toLowerCase()
  if (/yesterday/.test(t)) return shiftDay(today, -1)
  if (/tomorrow/.test(t)) return shiftDay(today, 1)
  const m = t.match(/\d{4}-\d{2}-\d{2}/)
  if (m && validDate(m[0])) return m[0]
  return today
}

/** Deterministic query detector — fast path, no AI. Returns null when not a known question. */
export function detectQuery(message: string, today: string = localDate()): Query | null {
  const t = message.toLowerCase().replace(/[’‘`]/g, "'")
  if (/how('| i)?s (my |the )?week|week (going|so far)|this week going|how did my week/.test(t)) return { kind: 'weekGoing', day: today }
  if (/did i journal|have i journaled|journal(ed)? this week|any journal|journal entries/.test(t)) return { kind: 'journalWeek', day: today }
  if (/what('| i)?s left|what remains|still (left|open|to do)|left to do|anything left/.test(t)) return { kind: 'leftToday', day: dayFromText(t, today) }
  if (/what did i (do|log)|summar(y|ize)|recap|how did (yesterday|today|my day)|what happened|how was my day/.test(t)) return { kind: 'daySummary', day: dayFromText(t, today) }
  return null
}

/** Free-tier AI classification for everything the deterministic patterns miss (typo-tolerant). */
export async function classifyQuery(message: string, today: string = localDate()): Promise<Query | null> {
  try {
    const r = await askJSON<{ kind?: string; day?: string | null }>(
      `You classify one message for a daily hour-by-hour task ledger app. Today is ${today}.
Reply with JSON only: {"kind":"daySummary"|"leftToday"|"weekGoing"|"journalWeek"|"none","day":"YYYY-MM-DD or null"}
- "daySummary": asks what the user did/logged on a day ("what did i do yesturday", "how did my day go", "summary of yesterday").
- "leftToday": asks what remains to do ("wat is left for 2day", "anything left", "still open").
- "weekGoing": asks how the week is going ("how did my weak go", "week so far").
- "journalWeek": asks whether the user wrote journal entries this week.
- "none": everything else — greetings, thanks, smalltalk, or anything that wants to add/change/delete tasks.
Set "day" when the question names a specific day (e.g. yesterday -> the day before today); null otherwise.`,
      message,
      10000,
    )
    if (typeof r?.kind === 'string' && KINDS.includes(r.kind)) {
      return { kind: r.kind as QueryKind, day: r.day && validDate(r.day) ? r.day : dayFromText(message, today) }
    }
  } catch {
    // AI unavailable or unparseable -> caller keeps its graceful fallback.
  }
  return null
}

/** Let the free-tier AI phrase the verified facts — but fall back to the deterministic text. */
export async function phraseReply(question: string, facts: string[], base: string): Promise<string> {
  try {
    const r = await askJSON<{ reply?: string }>(
      `You are ${BRAND.name} for a personal task ledger. Always reply in English (German terms may appear inline). The user asked: a question about their tasks/journal. You get VERIFIED FACTS taken directly from their database.
Rewrite the facts into a short, warm, human reply (max 5 lines).
Hard rules:
- Use ONLY the verified facts. Never add, round, estimate or invent anything.
- Copy every number, time, date, task title and status word EXACTLY as written. Write counts with digits (2, not two).
- When the facts list tasks or journal entries, mention them by name: quote journal text and task titles exactly.
- If the facts say nothing was logged, say that plainly.
Reply with JSON only: {"reply":"..."}`,
      `QUESTION: ${question}\n\nVERIFIED FACTS (from the database):\n${facts.join('\n')}`,
      10000,
    )
    const reply = typeof r?.reply === 'string' ? r.reply.trim() : ''
    return reply.length >= 8 ? reply : base
  } catch {
    return base
  }
}

/**
 * Pure fact computation for 'how is my week going' — given raw (day,status)
 * rows. Returns the fact lines and week totals (streak, success rate); the
 * caller phrases its own base reply and may pass facts to `phraseReply`.
 */
export type PerDayCount = { total: number; success: number; judged: number }

export function weekFacts(rows: Array<{ day: string; status: string }>, today: string): { facts: string[]; totals: PerDayCount & { streak: number } } {
  const ws = weekStart(today)
  const perDay = new Map<string, PerDayCount>()
  for (const r of rows) {
    const s = validStatus(r.status) ? r.status : 'Todo'
    const d = perDay.get(r.day) || { total: 0, success: 0, judged: 0 }
    d.total++
    if (s === 'Success') d.success++
    if (s !== 'Todo') d.judged++
    perDay.set(r.day, d)
  }
  let total = 0
  let success = 0
  let judged = 0
  const facts = [`Week: ${prettyWeekRange(ws)}`]
  for (let i = 0; i < 7; i++) {
    const day = shiftDay(ws, i)
    const p = perDay.get(day)
    if (!p?.total) continue
    total += p.total
    success += p.success
    judged += p.judged
    facts.push(`${prettyDay(day)}: ${p.total} tasks — ${p.success} Success, ${p.judged - p.success} not-success`)
  }
  const dayWith = (day: string) => (perDay.get(day)?.total || 0) > 0
  let cursor = dayWith(today) ? today : shiftDay(today, -1)
  let streak = 0
  while (dayWith(cursor)) {
    streak++
    cursor = shiftDay(cursor, -1)
  }
  const rate = judged ? Math.round((success / judged) * 1000) / 10 : null
  facts.push(`Week totals: ${total} tasks, ${success} Success, ${judged} judged${rate !== null ? `, success rate ${rate}%` : ''}`)
  facts.push(`Streak: ${streak} day(s) with tasks in a row`)
  return { facts, totals: { total, success, judged, streak } }
}

