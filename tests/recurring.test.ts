import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PATTERNS,
  WEEKDAY_NAMES,
  validPattern,
  validWeekday,
  matchesDay,
  matchingTemplates,
  buildRecurringRows,
  type RecurringRow,
} from '../src/recurring/index.js'

const tpl = (id: string, pattern: RecurringRow['pattern'], weekday: number | null = null, extra: Partial<RecurringRow> = {}): RecurringRow => ({
  id,
  user_id: 'u1',
  title: `task ${id}`,
  time_slot: '09:00-10:00',
  notes: null,
  pattern,
  weekday,
  active: true,
  created_at: '2026-12-01T00:00:00Z',
  ...extra,
})

test('pattern vocabulary and validation', () => {
  assert.deepEqual(PATTERNS, ['daily', 'weekdays', 'weekly'])
  assert.equal(validPattern('daily'), true)
  assert.equal(validPattern('weekly'), true)
  assert.equal(validPattern('everyday'), false)
  assert.equal(validWeekday(0), true)
  assert.equal(validWeekday(6), true)
  assert.equal(validWeekday(7), false)
  assert.equal(validWeekday(-1), false)
  assert.equal(validWeekday('mon'), false)
})

test('WEEKDAY_NAMES follow the 0=Sunday convention', () => {
  assert.equal(WEEKDAY_NAMES[0], 'Sun')
  assert.equal(WEEKDAY_NAMES[1], 'Mon')
  assert.equal(WEEKDAY_NAMES[6], 'Sat')
})

test('matchesDay: daily matches everything', () => {
  assert.equal(matchesDay(tpl('a', 'daily'), '2026-12-12'), true)
  assert.equal(matchesDay(tpl('a', 'daily'), '2026-12-13'), true)
})

test('matchesDay: weekdays fire Mon-Fri only', () => {
  const t = tpl('a', 'weekdays')
  assert.equal(matchesDay(t, '2026-12-07'), true) // Mon
  assert.equal(matchesDay(t, '2026-12-11'), true) // Fri
  assert.equal(matchesDay(t, '2026-12-12'), false) // Sat
  assert.equal(matchesDay(t, '2026-12-13'), false) // Sun
})

test('matchesDay: weekly fires on the template weekday', () => {
  const gym = tpl('gym', 'weekly', 3) // Wednesday
  assert.equal(matchesDay(gym, '2026-12-09'), true)
  assert.equal(matchesDay(gym, '2026-12-10'), false)
})

test('matchingTemplates filters inactive and non-matching templates', () => {
  const list = [
    tpl('daily', 'daily'),
    tpl('wk', 'weekdays'),
    tpl('sun', 'weekly', 0),
    tpl('paused', 'daily', null, { active: false }),
  ]
  const sat = matchingTemplates(list, '2026-12-12')
  assert.deepEqual(sat.map((t) => t.id), ['daily'])
  const mon = matchingTemplates(list, '2026-12-07')
  assert.deepEqual(mon.map((t) => t.id), ['daily', 'wk'])
  const sun = matchingTemplates(list, '2026-12-13')
  assert.deepEqual(sun.map((t) => t.id), ['daily', 'sun'])
})

test('buildRecurringRows: Todo rows with created_from_recurring, skips excluded', () => {
  const list = [tpl('a', 'daily', null, { time_slot: '18:00-19:00', title: 'Gym', notes: 'legs' }), tpl('b', 'daily', null, { time_slot: '09:00-10:00' })]
  const rows = buildRecurringRows(list, '2026-12-12', 'user-1', ['b'], (s) => s === '18:00-19:00')
  assert.deepEqual(rows, [
    { user_id: 'user-1', day: '2026-12-12', time_slot: '18:00-19:00', title: 'Gym', notes: 'legs', status: 'Todo', created_from_recurring: 'a' },
  ])
})
