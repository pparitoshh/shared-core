import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseQuickCreate, parseRecurringPhrase, detectStatusUpdate } from '../src/agent/index.js'

test('parseQuickCreate: title-first form', () => {
  assert.deepEqual(parseQuickCreate('add gym 18-19'), { title: 'gym', slot: '18:00-19:00' })
  assert.deepEqual(parseQuickCreate('log studied ML 9-10'), { title: 'studied ML', slot: '09:00-10:00' })
})

test('parseQuickCreate: slot-first with short bare title', () => {
  assert.deepEqual(parseQuickCreate('9 to 930 gym'), { title: 'gym', slot: '09:00-09:30' })
  assert.deepEqual(parseQuickCreate('9:30-10 bf'), { title: 'bf', slot: '09:30-10:00' })
})

test('parseQuickCreate: outcome words are NOT titles', () => {
  assert.equal(parseQuickCreate('9-10 done'), null)
  assert.equal(parseQuickCreate('9-10 success'), null)
  assert.equal(parseQuickCreate('the 9 to 10 slot'), null) // no title at all
})

test('parseQuickCreate: invalid times rejected', () => {
  assert.equal(parseQuickCreate('add gym 25-26'), null)
})

test('parseRecurringPhrase: daily/weekdays/weekly', () => {
  assert.deepEqual(parseRecurringPhrase('gym 18-19 every day'), { title: 'gym', slot: '18:00-19:00', pattern: 'daily', weekday: null })
  assert.deepEqual(parseRecurringPhrase('study ML 9-10 weekdays'), { title: 'study ML', slot: '09:00-10:00', pattern: 'weekdays', weekday: null })
  assert.deepEqual(parseRecurringPhrase('clean 10-11 every sunday'), { title: 'clean', slot: '10:00-11:00', pattern: 'weekly', weekday: 0 })
  assert.deepEqual(parseRecurringPhrase('add bf 930-10 every tues'), { title: 'bf', slot: '09:30-10:00', pattern: 'weekly', weekday: 2 })
  assert.equal(parseRecurringPhrase('gym 18-19 sometimes'), null)
  assert.equal(parseRecurringPhrase('shopping done'), null)
})

test("detectStatusUpdate: compact ranges 'completed 9-930' parse to half-hour slots", () => {
  const d = detectStatusUpdate('completed 9-930', '2026-12-12')!
  assert.equal(d.slot, '09:00-09:30')
  assert.equal(d.status, 'Success')
  // name + slot + no verb opener stays a create (null) — same as the app
  assert.equal(detectStatusUpdate('9-930 bf finished', '2026-12-12'), null)
})

test('v0.5.0: parseQuickCreate — point-time creates', () => {
  assert.deepEqual(parseQuickCreate('wake up 645'), { title: 'wake up', slot: '06:45' })
  assert.deepEqual(parseQuickCreate('call mom 9:17'), { title: 'call mom', slot: '09:17' })
  assert.deepEqual(parseQuickCreate('add wake up 6:45'), { title: 'wake up', slot: '06:45' })
  assert.deepEqual(parseQuickCreate('log brush teeth 710'), { title: 'brush teeth', slot: '07:10' })
  // ranges still win over the point branch
  assert.deepEqual(parseQuickCreate('brush 710-730'), { title: 'brush', slot: '07:10-07:30' })
  // status words, day-words and digit titles never become point creates
  assert.equal(parseQuickCreate('wake up done'), null)
  assert.equal(parseQuickCreate('add gym 25-26'), null)
  assert.equal(parseQuickCreate('9-10 done'), null)
  assert.equal(parseQuickCreate('wake up 645 every day'), null) // recurring phrase, not a create
})

test('v0.5.0: parseRecurringPhrase — point recurring with explicit minutes', () => {
  assert.deepEqual(parseRecurringPhrase('wake up 645 every day'), { title: 'wake up', slot: '06:45', pattern: 'daily', weekday: null })
  assert.deepEqual(parseRecurringPhrase('read 7:30-8:30 every day'), { title: 'read', slot: '07:30-08:30', pattern: 'daily', weekday: null })
  // bare hour without minutes is NOT a recurring point time ('gym 9 every day' stays unparseable)
  assert.equal(parseRecurringPhrase('gym 9 every day'), null)
})
