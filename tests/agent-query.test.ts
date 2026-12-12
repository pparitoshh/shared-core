import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectQuery, dayFromText, weekFacts, titleMatch, findTask, OPENCHAT_SYSTEM, OPENCHAT_RETRY } from '../src/agent/index.js'
import type { TaskRow } from '../src/core/index.js'

const TODAY = '2026-12-12' // Saturday

test('dayFromText: relative days and explicit dates', () => {
  assert.equal(dayFromText('what did i do yesterday', TODAY), '2026-12-11')
  assert.equal(dayFromText('tomorrow plan', TODAY), '2026-12-13')
  assert.equal(dayFromText('summary of 2026-12-09', TODAY), '2026-12-09')
  assert.equal(dayFromText('summary', TODAY), TODAY)
})

test('detectQuery: deterministic patterns, no AI', () => {
  assert.deepEqual(detectQuery('what did I do yesterday', TODAY), { kind: 'daySummary', day: '2026-12-11' })
  assert.deepEqual(detectQuery('how is my week going', TODAY), { kind: 'weekGoing', day: TODAY })
  assert.deepEqual(detectQuery("what's left today", TODAY), { kind: 'leftToday', day: TODAY })
  assert.deepEqual(detectQuery('did I journal this week', TODAY), { kind: 'journalWeek', day: TODAY })
  assert.equal(detectQuery('add gym 9-10', TODAY), null)
  assert.equal(detectQuery('hi', TODAY), null)
})

test('weekFacts: totals, per-day lines, streak', () => {
  const rows = [
    { day: '2026-12-10', status: 'Success' },
    { day: '2026-12-10', status: 'Success' },
    { day: '2026-12-10', status: 'Failure' },
    { day: '2026-12-11', status: 'Success' },
    { day: '2026-12-11', status: 'Todo' },
    { day: '2026-12-12', status: 'Success' },
  ]
  const { facts, totals } = weekFacts(rows, TODAY)
  assert.equal(totals.total, 6)
  assert.equal(totals.success, 4)
  assert.equal(totals.judged, 5)
  assert.equal(totals.streak, 3) // Fri, Sat logged; Sun–Wed 07–09 empty -> streak resets at today
  assert.ok(facts.some((f) => f.startsWith('Week: ')))
  assert.ok(facts.includes('Thu 10 Dec: 3 tasks — 2 Success, 1 not-success'))
  assert.ok(facts.includes('Week totals: 6 tasks, 4 Success, 5 judged, success rate 80%'))
  assert.ok(facts.includes('Streak: 3 day(s) with tasks in a row'))
})

test('titleMatch: substring both ways', () => {
  const r = { title: 'Studied ML' } as TaskRow
  assert.equal(titleMatch(r, 'studied ml'), true)
  assert.equal(titleMatch(r, 'studied'), true)
  assert.equal(titleMatch(r, 'gym'), false)
})

test('findTask: hallucinated from_slot only trusted when it agrees with the title', () => {
  const rows = [
    { id: '1', time_slot: '09:00-10:00', title: 'Studied ML' },
    { id: '2', time_slot: '18:00-19:00', title: 'Gym' },
  ] as unknown as TaskRow[]
  // from_slot hallucinated (no such row) but title agrees -> falls through to title
  assert.equal(findTask(rows, { action: 'update', from_slot: '07:00-08:00', title: 'Gym' } as never)!.title, 'Gym')
  assert.equal(findTask(rows, { action: 'update', time_slot: '18-19' } as never)!.title, 'Gym')
  assert.equal(findTask(rows, { action: 'update', title: 'ml' } as never)!.title, 'Studied ML')
  assert.equal(findTask(rows, { action: 'update', title: 'nothing' } as never), null)
})

test('prompts are app-agnostic and stable', () => {
  assert.ok(OPENCHAT_SYSTEM.includes('"update_status"'))
  assert.ok(OPENCHAT_SYSTEM.includes('TIME INFERENCE'))
  assert.ok(OPENCHAT_RETRY.includes('EXACT list for the target day'))
})
