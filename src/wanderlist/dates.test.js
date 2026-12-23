import { test, expect, describe } from 'vitest'
import { daysUntil, expiryLabel, isExpiringSoon, isPastExpired, isPlannedPast, formatMedium, formatTime, localOffsetString, monthGrid, stepMonth, entriesOnDay } from './dates.js'

describe('daysUntil', () => {
  test('counts whole calendar days, signed', () => {
    expect(daysUntil('2026-07-10', '2026-07-08')).toBe(2)
    expect(daysUntil('2026-07-08', '2026-07-08')).toBe(0)
    expect(daysUntil('2026-07-05', '2026-07-08')).toBe(-3)
    expect(daysUntil(null, '2026-07-08')).toBe(null)
  })
})

describe('expiryLabel', () => {
  const today = '2026-07-08'
  test('phrases relative to today', () => {
    expect(expiryLabel('2026-07-08', today)).toBe('expires today')
    expect(expiryLabel('2026-07-09', today)).toBe('expires tomorrow')
    expect(expiryLabel('2026-07-13', today)).toBe('expires in 5 days')
    expect(expiryLabel('2026-07-07', today)).toBe('expired yesterday')
    expect(expiryLabel('2026-07-05', today)).toBe('expired 3 days ago')
    expect(expiryLabel(null, today)).toBe('')
  })
})

describe('isExpiringSoon', () => {
  const today = '2026-07-08'
  test('unattended, within window, not past', () => {
    expect(isExpiringSoon({ attended: false, dateExpiring: '2026-07-10' }, { today })).toBe(true)
    expect(isExpiringSoon({ attended: false, dateExpiring: '2026-07-30' }, { today, days: 14 })).toBe(false)
    expect(isExpiringSoon({ attended: true, dateExpiring: '2026-07-10' }, { today })).toBe(false)
    expect(isExpiringSoon({ attended: false, dateExpiring: '2026-07-01' }, { today })).toBe(false) // past
    expect(isExpiringSoon({ attended: false, dateExpiring: null }, { today })).toBe(false)
  })
})

describe('isPastExpired', () => {
  const today = '2026-07-08'
  test('unattended and the deadline has already passed', () => {
    expect(isPastExpired({ attended: false, dateExpiring: '2026-07-05' }, today)).toBe(true)
    expect(isPastExpired({ attended: false, dateExpiring: '2026-07-08' }, today)).toBe(false) // today isn't past yet
    expect(isPastExpired({ attended: false, dateExpiring: '2026-07-10' }, today)).toBe(false)
    expect(isPastExpired({ attended: true, dateExpiring: '2026-07-05' }, today)).toBe(false) // attended sinks no more
    expect(isPastExpired({ attended: false, dateExpiring: null }, today)).toBe(false)
  })
})

describe('isPlannedPast', () => {
  const today = '2026-07-08'
  test('unattended and the planned date has slipped by', () => {
    expect(isPlannedPast({ attended: false, plannedDate: '2026-07-01' }, today)).toBe(true)
    expect(isPlannedPast({ attended: false, plannedDate: '2026-07-08' }, today)).toBe(false)
    expect(isPlannedPast({ attended: true, plannedDate: '2026-07-01' }, today)).toBe(false)
    expect(isPlannedPast({ attended: false, plannedDate: null }, today)).toBe(false)
  })
})

describe('formatMedium', () => {
  test('compact, year-unambiguous', () => {
    expect(formatMedium('2026-07-11')).toBe('11 Jul 2026')
    expect(formatMedium(null)).toBe('')
  })
  test('drops the year only when it matches today\'s', () => {
    expect(formatMedium('2026-11-14', '2026-11-12')).toBe('14 Nov')
    expect(formatMedium('2027-01-03', '2026-11-12')).toBe('3 Jan 2027')
  })
})

describe('formatTime', () => {
  test('24h clock, zero-padded hour (Romania uses military time)', () => {
    expect(formatTime('19:30')).toBe('19:30')
    expect(formatTime('8:05')).toBe('08:05')
    expect(formatTime('00:00')).toBe('00:00')
    expect(formatTime('12:00')).toBe('12:00')
  })
  test('blank/invalid input is the empty string', () => {
    expect(formatTime('')).toBe('')
    expect(formatTime(null)).toBe('')
    expect(formatTime('not a time')).toBe('')
    expect(formatTime('25:00')).toBe('')
  })
})

describe('localOffsetString', () => {
  test('a fixed-sign, zero-padded ISO UTC offset', () => {
    expect(localOffsetString(new Date())).toMatch(/^[+-]\d{2}:\d{2}$/)
  })
})

describe('monthGrid (Monday-start)', () => {
  test('rectangular weeks starting on a Monday, containing the month', () => {
    const weeks = monthGrid(2026, 6, 1) // July 2026 (July 1 is a Wednesday)
    expect(weeks.every(w => w.length === 7)).toBe(true)
    expect(weeks[0][0].key).toBe('2026-06-29') // the Monday before July 1
    const jul1 = weeks.flat().find(c => c.key === '2026-07-01')
    expect(jul1.inMonth).toBe(true)
    expect(weeks.flat().find(c => c.key === '2026-06-29').inMonth).toBe(false)
  })
})

describe('stepMonth', () => {
  test('wraps the year', () => {
    expect(stepMonth({ year: 2026, month: 6 }, 1)).toEqual({ year: 2026, month: 7 })
    expect(stepMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 })
    expect(stepMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 })
  })
})

describe('entriesOnDay', () => {
  const entries = [
    { id: 'a', plannedDate: '2026-07-11', dateExpiring: '2026-07-10' },
    { id: 'b', plannedDate: null, dateExpiring: '2026-07-11' },
    { id: 'c', plannedDate: '2026-07-12', dateExpiring: null },
  ]
  test('tags each match with its role(s); planned first; date can hit both', () => {
    expect(entriesOnDay(entries, '2026-07-11')).toEqual([
      { entry: entries[0], planned: true, expiring: false },
      { entry: entries[1], planned: false, expiring: true },
    ])
    expect(entriesOnDay(entries, '2026-07-10')).toEqual([
      { entry: entries[0], planned: false, expiring: true },
    ])
    expect(entriesOnDay(entries, '2026-07-20')).toEqual([])
  })
})

// Bucharest (the suite's TZ) springs forward on 28 Mar 2027 and falls back on 31 Oct
// 2027: days that are 23 and 25 hours long. Every key must still appear exactly once,
// in order, and daysUntil must count calendar days, not 24-hour blocks.
describe('daylight-saving months', () => {
  const keys = (y, m) => monthGrid(y, m, 1).flat().map(c => c.key)
  test.each([[2027, 2], [2027, 9]])('%i-%i grid has no repeated or missing day', (y, m) => {
    const k = keys(y, m)
    expect(new Set(k).size).toBe(k.length)
    for (let i = 1; i < k.length; i++) {
      const a = new Date(k[i - 1]), b = new Date(k[i])
      expect(Math.round((b - a) / 86400000)).toBe(1)
    }
    const inMonth = monthGrid(y, m, 1).flat().filter(c => c.inMonth).length
    expect(inMonth).toBe(31)
  })
  test('daysUntil across both switches', () => {
    expect(daysUntil('2027-03-29', '2027-03-27')).toBe(2)
    expect(daysUntil('2027-11-01', '2027-10-30')).toBe(2)
  })
  test('stepMonth crosses the year both ways', () => {
    expect(stepMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 })
    expect(stepMonth({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 })
  })
})

test('a day with several plans reads by the hour', async () => {
  const { entriesOnDay } = await import('./dates.js')
  const at = (name, plannedTime) => ({ name, plannedDate: '2026-12-29', plannedTime })
  expect(entriesOnDay([{ name: 'ends', dateExpiring: '2026-12-29' }, at('late', '21:30'), at('any', null), at('early', '11:00')], '2026-12-29').map(r => r.entry.name))
    .toEqual(['early', 'late', 'any', 'ends'])
})
