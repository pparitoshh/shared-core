import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDate, shiftDay, prettyDay, weekStart, prettyWeekRange, dayWeekday } from '../src/dates/index.js'

test('localDate builds from local time (not UTC)', () => {
  const d = new Date(2026, 11, 12, 23, 30)
  assert.equal(localDate(d), '2026-12-12')
  assert.equal(localDate(new Date(2026, 0, 1)), '2026-01-01')
})

test('shiftDay crosses month and year boundaries', () => {
  assert.equal(shiftDay('2026-12-12', 7), '2026-12-19')
  assert.equal(shiftDay('2026-12-12', -12), '2026-11-30')
  assert.equal(shiftDay('2026-01-01', -1), '2025-12-31')
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28')
  assert.equal(shiftDay('2024-03-01', -1), '2024-02-29')
  assert.equal(shiftDay('2026-12-12', 0), '2026-12-12')
})

test('prettyDay: short en-GB format', () => {
  assert.equal(prettyDay('2026-12-12'), 'Sat 12 Dec')
  assert.equal(prettyDay('2026-12-07'), 'Mon 7 Dec')
})

test('weekStart: Monday of the containing week', () => {
  assert.equal(weekStart('2026-12-12'), '2026-12-07') // Saturday -> Monday
  assert.equal(weekStart('2026-12-07'), '2026-12-07') // Monday stays
  assert.equal(weekStart('2026-12-13'), '2026-12-07') // Sunday belongs to the same week
  assert.equal(weekStart('2026-12-14'), '2026-12-14') // next Monday
})

test('dayWeekday: 0=Sunday..6=Saturday', () => {
  assert.equal(dayWeekday('2026-12-13'), 0)
  assert.equal(dayWeekday('2026-12-07'), 1)
  assert.equal(dayWeekday('2026-12-12'), 6)
})

test('prettyWeekRange: same month collapses the start', () => {
  assert.equal(prettyWeekRange('2026-12-07'), '7 – 13 Dec')
})

test('prettyWeekRange: crossing months keeps both', () => {
  assert.equal(prettyWeekRange('2026-11-30'), '30 Nov – 6 Dec')
})
