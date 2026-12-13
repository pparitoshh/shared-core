import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseJSON } from '../src/ai/index.js'
import { validDate, validSlot, validStatus, normalizeSlot, summarize, parseTimeToken, slotFromTokens, pointFromToken, isPointSlot } from '../src/core/index.js'
import { STATUS_ICON } from '../src/agent/index.js'

test('parseJSON: plain JSON object', () => {
  assert.deepEqual(parseJSON('{"reply":"hi"}'), { reply: 'hi' })
})

test('parseJSON: json fenced block', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 })
})

test('parseJSON: bare fences', () => {
  assert.deepEqual(parseJSON('```\n{"a":1}\n```'), { a: 1 })
})

test('parseJSON: thinking blocks stripped', () => {
  assert.deepEqual(parseJSON('<think>hmm let me think</think>{"a":2}'), { a: 2 })
})

test('parseJSON: prose around the object', () => {
  assert.deepEqual(parseJSON('Here is your answer: {"reply":"ok"} — hope that helps'), { reply: 'ok' })
})

test('parseJSON: nested object, takes outermost braces', () => {
  assert.deepEqual(parseJSON('x {"action":{"title":"gym"},"ok":true} y'), { action: { title: 'gym' }, ok: true })
})

test('parseJSON: rejects non-JSON', () => {
  assert.throws(() => parseJSON('no json here'), /did not return JSON/)
})

test('parseJSON: empty input', () => {
  assert.throws(() => parseJSON(''), /did not return JSON/)
})

test('validDate: real days pass, junk fails', () => {
  assert.equal(validDate('2026-12-12'), true)
  assert.equal(validDate('2024-02-29'), true)
  assert.equal(validDate('2023-02-29'), false)
  assert.equal(validDate('2026-13-01'), false)
  assert.equal(validDate('2026-12-32'), false)
  assert.equal(validDate('12-12-2026'), false)
  assert.equal(validDate(42), false)
  assert.equal(validDate(null), false)
})

test('validSlot: HH:MM-HH:MM with end after start', () => {
  assert.equal(validSlot('09:00-10:30'), true)
  assert.equal(validSlot('06:00-07:00'), true)
  assert.equal(validSlot('23:00-24:00'), true) // last hourly slot in the 06-24 ledger
  assert.equal(validSlot('24:00-25:00'), false)
  assert.equal(validSlot('10:00-09:00'), false)
  assert.equal(validSlot('09:00-09:00'), false)
  assert.equal(validSlot('9:00-10:00'), false)
  assert.equal(validSlot('junk'), false)
})

test('validStatus: the four statuses only', () => {
  for (const s of ['Todo', 'Success', 'Failure', 'Deferred']) assert.equal(validStatus(s), true)
  assert.equal(validStatus('done'), false)
  assert.equal(validStatus(''), false)
  assert.equal(validStatus(null), false)
})

test('normalizeSlot: loose input becomes canonical', () => {
  assert.equal(normalizeSlot('9-10'), '09:00-10:00')
  assert.equal(normalizeSlot('9:30-11'), '09:30-11:00')
  assert.equal(normalizeSlot('9 – 10'), '09:00-10:00')
  assert.equal(normalizeSlot('18-19'), '18:00-19:00')
  assert.equal(normalizeSlot('09:00-10:30'), '09:00-10:30')
  assert.equal(normalizeSlot('9-930'), '09:00-09:30') // compact tokens: '930' = 9:30
  assert.equal(normalizeSlot('930-10'), '09:30-10:00')
  assert.equal(normalizeSlot('10-9'), null)
  assert.equal(normalizeSlot('25-26'), null)
  assert.equal(normalizeSlot(null), null)
})

test('parseTimeToken / slotFromTokens: human time forms', () => {
  assert.deepEqual(parseTimeToken('930'), { h: 9, m: 30 })
  assert.deepEqual(parseTimeToken('0930'), { h: 9, m: 30 })
  assert.deepEqual(parseTimeToken('9'), { h: 9, m: 0 })
  assert.deepEqual(parseTimeToken('9:30'), { h: 9, m: 30 })
  assert.equal(parseTimeToken('2530'), null)
  assert.equal(parseTimeToken('966'), null)
  assert.equal(slotFromTokens('9', '930'), '09:00-09:30')
  assert.equal(slotFromTokens('9:30', '10'), '09:30-10:00')
  assert.equal(slotFromTokens('10', '9'), null)
})

test('summarize: counts by status, ignores invalid rows', () => {
  const rows = [
    { status: 'Success' as const },
    { status: 'Success' as const },
    { status: 'Todo' as const },
    { status: 'Failure' as const },
    { status: 'Deferred' as const },
    { status: 'bogus' as never },
  ]
  assert.deepEqual(summarize(rows as never), { total: 6, Todo: 1, Success: 2, Failure: 1, Deferred: 1 })
})

test('STATUS_ICON covers all statuses', () => {
  assert.equal(STATUS_ICON.Success, '✅')
  assert.equal(STATUS_ICON.Failure, '❌')
  assert.equal(STATUS_ICON.Deferred, '⏸')
  assert.equal(STATUS_ICON.Todo, '⏳')
})

test('v0.5.0: point slots — any minute, no end', () => {
  assert.equal(validSlot('06:45'), true)
  assert.equal(validSlot('09:17'), true)
  assert.equal(validSlot('23:55'), true)
  assert.equal(validSlot('24:00'), false)
  assert.equal(validSlot('06:60'), false)
  assert.equal(validSlot('06:45-07:10'), true) // ranges unchanged
  assert.equal(isPointSlot('06:45'), true)
  assert.equal(isPointSlot('06:45-07:10'), false)
})

test('v0.5.0: pointFromToken — arbitrary minute tokens', () => {
  assert.equal(pointFromToken('645'), '06:45')
  assert.equal(pointFromToken('6:47'), '06:47')
  assert.equal(pointFromToken('0917'), '09:17')
  assert.equal(pointFromToken('9:17'), '09:17')
  assert.equal(pointFromToken('25'), null)
  assert.equal(pointFromToken('6:70'), null)
})

test('v0.5.0: slotFromTokens — any minute ranges', () => {
  assert.equal(slotFromTokens('645', '710'), '06:45-07:10')
  assert.equal(slotFromTokens('6:50', '7:10'), '06:50-07:10')
  assert.equal(slotFromTokens('7:10', '6:50'), null)
})

test('v0.5.0: normalizeSlot — loose point + range times', () => {
  assert.equal(normalizeSlot('645'), '06:45')
  assert.equal(normalizeSlot('6:47'), '06:47')
  assert.equal(normalizeSlot('9'), '09:00')
  assert.equal(normalizeSlot('6:45-7:10'), '06:45-07:10')
  assert.equal(normalizeSlot('650-710'), '06:50-07:10')
  assert.equal(normalizeSlot('junk'), null)
  assert.equal(normalizeSlot('25:70'), null)
})
