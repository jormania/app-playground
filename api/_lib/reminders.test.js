import { test, expect, describe } from 'vitest'
import {
  addDays, zonedTodayKey, zonedTomorrowKey, zonedHour, zonedWeekday, daysSince,
  splitPlannedStart, formatTime24, statusesFor, selectDueTomorrow, selectStaleIdeas, buildReminderEmail, dayName, howSoon } from './reminders.js'

describe('addDays', () => {
  test('advances a key, crossing month/year and DST safely', () => {
    expect(addDays('2026-07-08', 1)).toBe('2026-07-09')
    expect(addDays('2026-07-31', 1)).toBe('2026-08-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30') // EU DST change day
  })
})

describe('zoned today/tomorrow (Europe/Bucharest)', () => {
  test('resolves the local calendar day, not UTC', () => {
    // 22:30 UTC on Jul 8 is already 01:30 Jul 9 in Bucharest (UTC+3 in summer).
    const lateUtc = new Date('2026-07-08T22:30:00Z')
    expect(zonedTodayKey(lateUtc, 'Europe/Bucharest')).toBe('2026-07-09')
    expect(zonedTomorrowKey(lateUtc, 'Europe/Bucharest')).toBe('2026-07-10')
    // Mid-morning UTC stays on the same day.
    const morningUtc = new Date('2026-07-08T09:00:00Z')
    expect(zonedTomorrowKey(morningUtc, 'Europe/Bucharest')).toBe('2026-07-09')
  })
})

describe('zonedHour', () => {
  test('resolves the local hour, both DST offsets', () => {
    // Summer (EEST, UTC+3): 16:00 UTC -> 19:00 local.
    expect(zonedHour(new Date('2026-07-08T16:00:00Z'), 'Europe/Bucharest')).toBe(19)
    // Winter (EET, UTC+2): 17:00 UTC -> 19:00 local.
    expect(zonedHour(new Date('2026-01-08T17:00:00Z'), 'Europe/Bucharest')).toBe(19)
    // The "wrong" cron entry for the season resolves to a different hour, not 19.
    expect(zonedHour(new Date('2026-07-08T17:00:00Z'), 'Europe/Bucharest')).toBe(20)
  })
})

describe('splitPlannedStart', () => {
  test('splits a datetime into date + time; a bare date has no time; empty is null/null', () => {
    expect(splitPlannedStart('2026-07-12T19:30:00.000+03:00')).toEqual({ date: '2026-07-12', time: '19:30' })
    expect(splitPlannedStart('2026-07-12')).toEqual({ date: '2026-07-12', time: null })
    expect(splitPlannedStart(null)).toEqual({ date: null, time: null })
  })
})

describe('formatTime24', () => {
  test('normalizes to zero-padded 24h (Romania uses military time)', () => {
    expect(formatTime24('19:30')).toBe('19:30')
    expect(formatTime24('0:05')).toBe('00:05')
    expect(formatTime24('12:00')).toBe('12:00')
    expect(formatTime24(null)).toBe('')
    expect(formatTime24('nope')).toBe('')
  })
})

describe('statusesFor', () => {
  const day = '2026-07-09'
  test('expiring, planned (undecided), and planned+going are distinct', () => {
    expect(statusesFor({ dateExpiring: day }, day)).toEqual(['expiring'])
    expect(statusesFor({ plannedDate: day, going: false }, day)).toEqual(['planned'])
    expect(statusesFor({ plannedDate: day, going: true }, day)).toEqual(['going'])
    expect(statusesFor({ dateExpiring: day, plannedDate: day, going: true }, day)).toEqual(['expiring', 'going'])
    expect(statusesFor({ dateExpiring: '2026-07-10' }, day)).toEqual([])
  })
})

describe('zonedWeekday (Europe/Bucharest)', () => {
  test('resolves the local weekday, 0 = Sunday', () => {
    // 2026-07-12 is a Sunday.
    expect(zonedWeekday(new Date('2026-07-12T09:00:00Z'), 'Europe/Bucharest')).toBe(0)
    // 2026-07-13 is a Monday.
    expect(zonedWeekday(new Date('2026-07-13T09:00:00Z'), 'Europe/Bucharest')).toBe(1)
    // Late UTC that's already the next local day flips the weekday.
    expect(zonedWeekday(new Date('2026-07-12T22:30:00Z'), 'Europe/Bucharest')).toBe(1) // Monday in Bucharest
  })
})

describe('daysSince', () => {
  test('whole days between two keys, DST-safe', () => {
    expect(daysSince('2026-07-01', '2026-07-31')).toBe(30)
    expect(daysSince('2026-07-31', '2026-07-31')).toBe(0)
    expect(daysSince('2026-03-01', '2026-04-01')).toBe(31) // spans EU DST change
    expect(daysSince('bad', '2026-07-31')).toBeNull()
  })
})

describe('selectStaleIdeas', () => {
  const today = '2026-07-31'
  const items = [
    { name: 'Old idea', attended: false, plannedDate: null, dateExpiring: null, dateAdded: '2026-06-01' },   // 60d -> nudge
    { name: 'Fresh idea', attended: false, plannedDate: null, dateExpiring: null, dateAdded: '2026-07-20' }, // 11d -> too new
    { name: 'Planned', attended: false, plannedDate: '2026-08-01', dateExpiring: null, dateAdded: '2026-01-01' }, // has a date -> skip
    { name: 'Expiring', attended: false, plannedDate: null, dateExpiring: '2026-08-01', dateAdded: '2026-01-01' }, // has a date -> skip
    { name: 'Done', attended: true, plannedDate: null, dateExpiring: null, dateAdded: '2026-01-01' },        // attended -> skip
    { name: 'Exactly 30d', attended: false, plannedDate: null, dateExpiring: null, dateAdded: '2026-07-01' }, // 30d -> included (>=)
  ]
  test('unattended, dateless, and at least minAgeDays old', () => {
    expect(selectStaleIdeas(items, today, 30).map(i => i.name)).toEqual(['Old idea', 'Exactly 30d'])
  })
  test('respects a custom min age', () => {
    expect(selectStaleIdeas(items, today, 45).map(i => i.name)).toEqual(['Old idea'])
  })
})

describe('selectDueTomorrow', () => {
  const items = [
    { name: 'A', attended: false, dateExpiring: '2026-07-09' },                          // expiring
    { name: 'B', attended: true, dateExpiring: '2026-07-09' },                            // attended -> skip
    { name: 'C', attended: false, dateExpiring: '2026-07-10' },                           // wrong day -> skip
    { name: 'D', attended: false, dateExpiring: null, plannedDate: null },                // nothing due -> skip
    { name: 'E', attended: false, plannedDate: '2026-07-09', going: false },              // planned, undecided
    { name: 'F', attended: false, plannedDate: '2026-07-09', going: true },               // going
    { name: 'G', attended: true, plannedDate: '2026-07-09', going: true },                // attended -> skip, even though going
  ]
  test('unattended items due tomorrow via Expiring, Planned, or Going, each labelled', () => {
    const due = selectDueTomorrow(items, '2026-07-09')
    expect(due.map(i => i.name)).toEqual(['A', 'E', 'F'])
    expect(due.find(i => i.name === 'A').statuses).toEqual(['expiring'])
    expect(due.find(i => i.name === 'E').statuses).toEqual(['planned'])
    expect(due.find(i => i.name === 'F').statuses).toEqual(['going'])
  })
  test('empty day key -> nothing', () => {
    expect(selectDueTomorrow(items, '')).toEqual([])
  })
})

describe('buildReminderEmail', () => {
  test('singular subject explains the status; greeting uses the name', () => {
    const { subject, text, html } = buildReminderEmail(
      [{ name: 'Jazz', place: 'Uranus', link: 'https://x', statuses: ['expiring'] }],
      { name: 'Gabe' }
    )
    expect(subject).toBe('Last chance tomorrow: Jazz')
    expect(text).toContain('Hi Gabe,')
    expect(text).toContain('Jazz')
    expect(html).toContain('href="https://x"')
    expect(html).toContain('Last chance')
  })
  test('plural subject counts the items', () => {
    const { subject } = buildReminderEmail(
      [{ name: 'A', statuses: ['expiring'] }, { name: 'B', statuses: ['planned'] }], {}
    )
    expect(subject).toBe('Tomorrow: 1 to confirm, 1 on its last day')
  })
  test('the day once, then what you are going to by the hour, what is undecided, and what ends', () => {
    const id = '4f6b2a5e0c1d4a6e9b1a2f3c4d5e6f70'
    const { subject, text, html } = buildReminderEmail([
      { name: 'Ends', statuses: ['expiring'] },
      { name: 'Late', statuses: ['going'], plannedTime: '21:30' },
      { id, name: 'Concert', place: 'Sala Radio', statuses: ['going'], plannedTime: '9:30', ticketFiles: [{}] },
      { name: 'Museum', statuses: ['planned'] },
    ], { today: '2026-12-25', origin: 'https://a.ro' })
    expect(subject).toBe('Tomorrow: 2 confirmed, 1 to confirm, 1 on its last day')
    expect(text).toContain('Tomorrow, Sat 26 December')
    const order = ['GOING', '• Concert\n  09:30\n  Sala Radio · ticket saved', '• Late\n  21:30', 'NOT CONFIRMED YET', '• Museum', 'LAST CHANCE', '• Ends'].map((x) => text.indexOf(x))
    expect(order).not.toContain(-1)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(text).not.toContain('undefined')
    expect(html).toContain(`href="https://a.ro/wanderlist-react.html#/entry/${id}"`)
    expect(html).toContain('>Map</a>')
  })
  test('a night that also expires that day is said once', () => {
    const { subject, text } = buildReminderEmail([{ name: 'Both', statuses: ['expiring', 'going'], plannedTime: '09:00' }], {})
    expect(subject).toBe('Tomorrow at 09:00: Both')
    expect(text.match(/Both/g)).toHaveLength(1)
    expect(text).not.toMatch(/last chance|expire/i)
    expect(buildReminderEmail([{ name: 'Maybe', statuses: ['planned'], plannedTime: '19:30' }], {}).subject).toBe('Tomorrow at 19:30, if you’re going: Maybe')
  })
  test('escapes HTML in names', () => {
    const { html } = buildReminderEmail([{ name: 'A & <b>B</b>', statuses: ['expiring'] }], {})
    expect(html).toContain('A &amp; &lt;b&gt;B&lt;/b&gt;')
  })
  test('due items lead the subject even when ideas are also present', () => {
    const { subject, text, html } = buildReminderEmail(
      [{ name: 'Jazz', statuses: ['expiring'] }],
      { ideas: [{ name: 'Ramen place' }, { name: 'Rooftop bar' }] }
    )
    expect(subject).toBe('Last chance tomorrow: Jazz')
    expect(text).toContain('Ideas still waiting for a date')
    expect(text).toContain('Ramen place')
    expect(html).toContain('Rooftop bar')
  })
  test('ideas-only email gets its own subject and no due section', () => {
    const one = buildReminderEmail([], { ideas: [{ name: 'Ramen place' }] })
    expect(one.subject).toBe('Wanderlist: an idea you haven’t scheduled')
    expect(one.text).not.toMatch(/tomorrow/i)
    const many = buildReminderEmail([], { ideas: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] })
    expect(many.subject).toBe('Wanderlist: 3 ideas you haven’t scheduled')
  })
})

describe('splitPlannedStart on Bucharest’s clock', () => {
  test('converts UTC and keeps a Bucharest hour', () => {
    expect(splitPlannedStart('2026-12-29T22:30:00.000Z')).toEqual({ date: '2026-12-30', time: '00:30' })
    expect(splitPlannedStart('2026-11-10T19:00:00.000+03:00')).toEqual({ date: '2026-11-10', time: '19:00' })
  })
})

describe('a day, and how long until it', () => {
  test('is counted in what you would plan by', () => {
    const at = (key) => howSoon(key, '2026-12-25')
    expect(['2026-12-24', '2026-12-25', '2026-12-26', '2027-01-04', '2027-01-08', '2027-02-20', '2027-04-23', null].map(at)).toEqual(['', 'today', 'tomorrow', 'in 10 days', 'in 2 weeks', 'in 8 weeks', 'in 4 months', ''])
  })
  test('has its year only when it is far off', () => {
    expect(dayName('2027-01-04', '2026-12-25')).toBe('Mon 4 January')
    expect(dayName('2028-01-04', '2026-12-25')).toBe('Tue 4 January 2028')
  })
})
