import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  detectStatusUpdate,
  nameScore,
  resolveTargets,
  correct,
  lev,
  taskLine,
  type StatusUpdate,
} from '../src/agent/index.js'
import type { TaskRow } from '../src/core/index.js'

const row = (slot: string, title: string, status: TaskRow['status'] = 'Todo', notes: string | null = null): TaskRow => ({
  id: slot + '-' + title,
  user_id: 'u1',
  day: '2026-12-12',
  time_slot: slot,
  title,
  status,
  notes,
  created_at: '2026-12-12T00:00:00Z',
})

const DAY = '2026-12-12' // a Saturday

test('lev distance basics', () => {
  assert.equal(lev('faild', 'failed'), 1) // single insertion
  assert.equal(lev('finshed', 'finished'), 1) // single insertion ('i')
  assert.equal(lev('alrwdy', 'already'), 2)
  assert.equal(lev('same', 'same'), 0)
})

test('correct snaps status-word typos to known words', () => {
  assert.equal(correct('faild'), 'failed')
  assert.equal(correct('finshed'), 'finished')
  assert.equal(correct('alrwdy'), 'already')
  assert.equal(correct('defered'), 'deferred')
  assert.equal(correct('gym'), 'gym') // not in dict, too short to snap
})

test("detectStatusUpdate: 'shopping done'", () => {
  const d = detectStatusUpdate('shopping done', DAY)!
  assert.equal(d.status, 'Success')
  assert.equal(d.name, 'shopping')
  assert.equal(d.slot, null)
  assert.equal(d.bare, false)
  assert.equal(d.day, DAY)
})

test("detectStatusUpdate: heavy voice typos 'not todo, i finshed alrwdy for today'", () => {
  const d = detectStatusUpdate('not todo, i finshed alrwdy for today', DAY)!
  assert.equal(d.status, 'Success')
  assert.equal(d.bare, true) // no task named -> the single task of the day
})

test("detectStatusUpdate: typo status word 'yoga faild' -> Failure", () => {
  const d = detectStatusUpdate('yoga faild', DAY)!
  assert.equal(d.status, 'Failure')
  assert.equal(d.name, 'yoga')
})

test("detectStatusUpdate: 'mark gym failed' keeps the verb out of the name", () => {
  const d = detectStatusUpdate('mark gym failed', DAY)!
  assert.equal(d.status, 'Failure')
  assert.equal(d.name, 'gym')
})

test("detectStatusUpdate: '9-10: studied ML, success' is a create, not a flip (no verb opener)", () => {
  assert.equal(detectStatusUpdate('9-10: studied ML, success', DAY), null)
})

test("detectStatusUpdate: 'completed 10-11' flips with verb opener", () => {
  const d = detectStatusUpdate('completed 10-11', DAY)!
  assert.equal(d.status, 'Success')
  assert.equal(d.slot, '10:00-11:00')
})

test("detectStatusUpdate: 'update the 9 to 10 slot today already done with Jim'", () => {
  const d = detectStatusUpdate('update the 9 to 10 slot today already done with Jim', DAY)!
  assert.equal(d.status, 'Success')
  assert.equal(d.slot, '09:00-10:00')
  assert.equal(d.notes, 'Jim')
  assert.equal(d.day, DAY)
})

test("detectStatusUpdate: 'yesterday' moves the day", () => {
  const d = detectStatusUpdate('yesterday shopping done', DAY)!
  assert.equal(d.day, '2026-12-11')
})

test("detectStatusUpdate: weekday names resolve within the Monday-start week", () => {
  const d = detectStatusUpdate('wednesday reading done', DAY)! // Sat 2026-12-12 -> Wed = 2026-12-09
  assert.equal(d.day, '2026-12-09')
})

test("detectStatusUpdate: 'not done' is ambiguous -> null", () => {
  assert.equal(detectStatusUpdate('shopping not done', DAY), null)
})

test("detectStatusUpdate: action verbs route to the AI path instead", () => {
  assert.equal(detectStatusUpdate('add gym 9-10', DAY), null)
  assert.equal(detectStatusUpdate('move gym to 18-19', DAY), null)
  assert.equal(detectStatusUpdate('journal: how the day went', DAY), null)
})

test('nameScore: substring beats fuzzy tokens', () => {
  const r = row('09:00-10:00', 'Studied ML')
  assert.equal(nameScore(r, 'studied ml'), 100) // full substring
  assert.equal(nameScore(r, 'ml'), 100) // 'ml' is a substring of 'studied ml'
})

test('nameScore: short query is a substring hit', () => {
  const r = row('09:00-10:00', 'Gym')
  assert.equal(nameScore(r, 'gym'), 100)
})

test('resolveTargets: exact slot wins, then start-pin, then fuzzy name', () => {
  const rows = [row('09:00-10:00', 'Studied ML'), row('09:00-10:30', 'Gym'), row('18:00-19:00', 'Reading')]
  assert.deepEqual(resolveTargets(rows, '', '09:00-10:30').map((r) => r.title), ['Gym'])
  // 'the 9 to 10 slot' vs 09:00-10:30 — start time pins it
  assert.deepEqual(resolveTargets(rows, '', '09:00-10:00').map((r) => r.title), ['Studied ML'])
  assert.deepEqual(resolveTargets(rows, 'gym', null).map((r) => r.title), ['Gym'])
  // 'extra shopping' has no strong match; with a single weak candidate the
  // committed algorithm keeps the top scorer — the app asks which one when
  // ambiguity could flip silently (single candidate is unambiguous enough).
  const rows2 = [row('10:00-11:00', 'shopping')]
  assert.deepEqual(resolveTargets(rows2, 'extra shopping', null).map((r) => r.title), ['shopping'])
})

test('resolveTargets: multiple same-score candidates come back best-first', () => {
  const rows = [row('10:00-11:00', 'shopping'), row('18:00-19:00', 'shopping')]
  const res = resolveTargets(rows, 'shopping', null)
  assert.equal(res.length, 2)
  assert.equal(res[0].time_slot, '10:00-11:00')
})

test('taskLine formats slot title and icon', () => {
  assert.equal(taskLine(row('09:00-10:00', 'Gym', 'Success')), '09:00-10:00 Gym — ✅ Success')
})

test('StatusUpdate type shape is preserved (fields used by app wrappers)', () => {
  const d: StatusUpdate = { status: 'Todo', name: '', slot: null, day: DAY, bare: true, notes: null }
  assert.equal(d.bare, true)
})
