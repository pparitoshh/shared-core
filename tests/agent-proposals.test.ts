import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  userNow,
  slotEnd,
  normalizeStatus,
  sniffStatus,
  numList,
  mergeNotes,
  formatDayList,
  normalizeKind,
  precheckProposal,
} from '../src/agent/index.js'
import type { TaskRow } from '../src/core/index.js'

const row = (slot: string, title: string, status: TaskRow['status'] = 'Todo', notes: string | null = null): TaskRow => ({
  id: slot,
  user_id: 'u1',
  day: '2026-12-12',
  time_slot: slot,
  title,
  status,
  notes,
  created_at: '2026-12-12T00:00:00Z',
})

test('userNow derives day+clock from the client UTC offset', () => {
  // 2026-12-12T10:30:00Z with a UTC+1 client (offset = -60) -> local 11:30
  const real = Date.now
  Date.now = () => Date.UTC(2026, 11, 12, 10, 30)
  const n = userNow(-60)
  const n0 = userNow(null)
  Date.now = real
  assert.equal(n.day, '2026-12-12')
  assert.equal(n.hhmm, '11:30')
  assert.equal(n0.hhmm, '10:30')
})

test('slotEnd', () => {
  assert.equal(slotEnd('09:00-10:30'), '10:30')
  assert.equal(slotEnd('18:00-19:00'), '19:00')
})

test('normalizeStatus: free-tier spellings map onto ledger statuses', () => {
  assert.equal(normalizeStatus('Success'), 'Success')
  assert.equal(normalizeStatus('Failed'), 'Failure')
  assert.equal(normalizeStatus('done'), 'Success')
  assert.equal(normalizeStatus('went well'), 'Success')
  assert.equal(normalizeStatus('Postponed'), 'Deferred')
  assert.equal(normalizeStatus('skipped'), 'Failure')
  assert.equal(normalizeStatus('did not happen'), 'Failure')
  assert.equal(normalizeStatus('Todo'), 'Todo')
  assert.equal(normalizeStatus('banana'), null)
  assert.equal(normalizeStatus(null), null)
})

test('sniffStatus reads outcomes straight from the message', () => {
  assert.equal(sniffStatus('gym, success'), 'Success')
  assert.equal(sniffStatus('16-17: gym, success'), 'Success')
  assert.equal(sniffStatus('reading skipped'), 'Failure')
  assert.equal(sniffStatus('dentist postponed'), 'Deferred')
  assert.equal(sniffStatus('add gym 9-10'), null)
})

test('numList numbers the candidates', () => {
  assert.equal(numList([row('09:00-10:00', 'Gym', 'Success'), row('18:00-19:00', 'Reading')]), '1) 09:00-10:00 Gym (Success)\n2) 18:00-19:00 Reading (Todo)')
})

test('mergeNotes appends without duplicating, capped at 300', () => {
  assert.equal(mergeNotes(null, 'Jim'), 'Jim')
  assert.equal(mergeNotes('legs', 'Jim'), 'legs; Jim')
  assert.equal(mergeNotes('legs; Jim', 'Jim'), 'legs; Jim')
  assert.equal(mergeNotes('legs', null), 'legs')
})

test('formatDayList marks past slots and notes', () => {
  const now = { day: '2026-12-12', hhmm: '12:00' }
  const out = formatDayList(
    [row('09:00-10:00', 'Gym', 'Todo'), row('11:00-12:00', 'Reading', 'Success', 'ch 2'), row('18:00-19:00', 'Dinner', 'Todo', null)],
    '2026-12-12',
    now,
  )
  assert.ok(out.includes('CURRENT STATE (2026-12-12, today, authoritative): 3 tasks'))
  assert.ok(out.includes('09:00-10:00 Gym — ⏳ Todo (past, still Todo)'))
  assert.ok(out.includes('11:00-12:00 Reading — ✅ Success (past) (notes: ch 2)'))
  assert.ok(out.includes('18:00-19:00 Dinner — ⏳ Todo'))
})

test('formatDayList: empty day', () => {
  assert.equal(formatDayList([], '2026-12-12', { day: '2026-12-12', hhmm: '09:00' }), 'CURRENT STATE (2026-12-12, authoritative): nothing logged')
})

test('normalizeKind maps free-tier synonyms', () => {
  assert.equal(normalizeKind('update_status'), 'update_status')
  assert.equal(normalizeKind('update'), 'update_status')
  assert.equal(normalizeKind('add'), 'create')
  assert.equal(normalizeKind('remove'), 'delete')
  assert.equal(normalizeKind('create'), 'create')
})

test('precheckProposal: update_status keeps target day, status, notes', () => {
  const p = precheckProposal({ kind: 'update_status', day: '2026-12-11', status: 'Success', title: 'Gym', notes: 'Jim', time_slot: '9-10' }, '2026-12-12', { day: '2026-12-12', hhmm: '12:00' })
  assert.equal(p.kind, 'update_status')
  assert.deepEqual(p, { kind: 'update_status', targetDay: '2026-12-11', status: 'Success', name: 'Gym', notes: 'Jim', slot: '09:00-10:00', pastSlot: false })
})

test('precheckProposal: misspelled statuses are normalized before precheck', () => {
  const p = precheckProposal({ kind: 'update_status', status: 'Failed' }, '2026-12-12', { day: '2026-12-12', hhmm: '09:00' })
  assert.equal(p.kind, 'update_status')
  if (p.kind === 'update_status') assert.equal(p.status, 'Failure')
  // a status word that maps to nothing stays unresolved
  assert.equal(precheckProposal({ kind: 'update_status', status: 'banana' }, '2026-12-12', { day: '2026-12-12', hhmm: '09:00' }).kind, 'unresolved')
})

test('precheckProposal: create requires a slot', () => {
  assert.equal(precheckProposal({ kind: 'create', title: 'Gym' }, '2026-12-12', { day: '2026-12-12', hhmm: '09:00' }).kind, 'unresolved')
  const ok = precheckProposal({ kind: 'create', title: 'Gym', time_slot: '9-10', status: 'Success' }, '2026-12-12', { day: '2026-12-12', hhmm: '09:00' })
  assert.equal(ok.kind, 'create')
  if (ok.kind === 'create') assert.equal(ok.slot, '09:00-10:00')
})

test('precheckProposal: past-slot inference flags only past slots', () => {
  const p = precheckProposal({ kind: 'update_status', status: 'Success', reason: 'past-slot', time_slot: '9-10' }, '2026-12-12', { day: '2026-12-12', hhmm: '12:00' })
  assert.equal(p.kind, 'update_status')
  if (p.kind === 'update_status') assert.equal(p.pastSlot, true)
  const f = precheckProposal({ kind: 'update_status', status: 'Success', reason: 'past-slot', time_slot: '18-19' }, '2026-12-12', { day: '2026-12-12', hhmm: '12:00' })
  if (f.kind === 'update_status') assert.equal(f.pastSlot, false)
})

test('v0.5.0: slotEnd — a point slot ends at its own time', () => {
  assert.equal(slotEnd('06:45'), '06:45')
  assert.equal(slotEnd('06:45-07:10'), '07:10')
})
