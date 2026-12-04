import { describe, test, expect } from 'vitest'
import {
  bucharestDayKey, startOfDay, dayKey, dayOf, addDays, daysBetween, lensesFor, isPast, hasStarted,
  isRunningNow, isLongRun, isOpenEnded, formatWhen, formatTime, endOfWeek, weekendRange, daysLeft,
  isClosingSoon, bucharestIso, spanOf, dayHeading,
} from './dates.js'
import { buildStream, emptyFilters, countsInView, isNewToYou } from './search.js'
import { diff, toSnapshot } from './changes.js'
import { expiryFor, toDraft } from './wanderlist.js'
import { dismissalProps, splitStart } from './notion.js'
import { normalizeEvent } from './model.js'

// Every instant here carries an explicit offset, so these tests mean the same
// thing on a machine in Bucharest, in UTC or in Tokyo — which is the point: the
// app's calendar is Bucharest's, not the device's. (Run this file under another
// TZ to check: `TZ=Asia/Tokyo npx vitest run src/radar-b/temporal.test.js`.)
const at = (iso) => new Date(iso)
const ev = (over) => normalizeEvent({ id: 'e', name: 'x', ...over })
const lenses = (e, now) => [...lensesFor(e, now)].sort()
const stream = (events, view, now) => buildStream(events, { view, filters: emptyFilters(), now })

describe('Bucharest calendar, not the machine’s', () => {
  test('01:30 in Bucharest is already the next day, though UTC is still on the previous one', () => {
    const now = at('2026-08-19T22:30:00Z') // 01:30 on the 20th in Bucharest
    expect(now.toISOString().slice(0, 10)).toBe('2026-08-19')
    expect(bucharestDayKey(now)).toBe('2026-08-20')
    expect(dayKey(startOfDay(now))).toBe('2026-08-20')
  })

  test('an event on the 20th is "today" at 01:30 Bucharest time', () => {
    const now = at('2026-08-19T22:30:00Z')
    expect(lensesFor(ev({ start: '2026-08-20' }), now).has('tonight')).toBe(true)
    expect(isPast(ev({ start: '2026-08-19' }), now)).toBe(true)
  })

  test('a timed event stored in UTC is filed under its Bucharest day and shown at its Bucharest hour', () => {
    // 00:30 on Saturday the 22nd in Bucharest, written in UTC on the Friday.
    const e = ev({ start: '2026-08-21T21:30:00.000Z', hasTime: true })
    expect(dayKey(dayOf(e.start))).toBe('2026-08-22')
    expect(formatTime(e.start)).toBe('00:30')
    const friday = at('2026-08-21T12:00:00+03:00')
    expect(lensesFor(e, friday).has('tonight')).toBe(false)
    expect(lensesFor(e, friday).has('tomorrow')).toBe(true)
  })

  test('bucharestIso uses the offset Bucharest has on that date', () => {
    expect(bucharestIso('2026-07-01', '21:00')).toBe('2026-07-01T21:00:00+03:00')
    expect(bucharestIso('2026-12-04', '21:00')).toBe('2026-12-04T21:00:00+02:00')
    expect(formatTime(bucharestIso('2026-12-04', '21:00'))).toBe('21:00')
  })

  test('Wanderlist dates and the dismissal date are Bucharest’s date', () => {
    const now = at('2026-08-19T22:30:00Z')
    expect(toDraft(ev({ start: '2026-08-25' }), now).dateAdded).toBe('2026-08-20')
    expect(dismissalProps(true, now)['Dismissed At'].date.start).toBe('2026-08-20')
    expect(splitStart('2026-08-21T21:30:00.000Z')).toEqual({ date: '2026-08-22', time: '00:30' })
  })
})

describe('daylight-saving transitions', () => {
  // 2026: summer time starts Sunday 29 March (03:00 → 04:00), ends Sunday 25 October
  // (04:00 → 03:00). Adding 24h of milliseconds across either used to shift "tomorrow".
  test('spring forward: on the Sunday, Monday is still "tomorrow"', () => {
    const sunday = at('2026-03-29T10:00:00+03:00')
    expect(lenses(ev({ start: '2026-03-30' }), sunday)).toContain('tomorrow')
    expect(lenses(ev({ start: '2026-03-29' }), sunday)).toContain('tonight')
  })

  test('fall back: on the Sunday, Monday is still "tomorrow" and Sunday is "today"', () => {
    const sunday = at('2026-10-25T10:00:00+02:00')
    expect(lenses(ev({ start: '2026-10-26' }), sunday)).toContain('tomorrow')
    expect(lenses(ev({ start: '2026-10-25' }), sunday)).toEqual(['tonight', 'week', 'weekend'])
  })

  test('the weekend and the week stay whole across both changes', () => {
    const fri = at('2026-10-23T12:00:00+03:00')
    expect(dayKey(weekendRange(fri).to)).toBe('2026-10-25')
    expect(dayKey(endOfWeek(fri))).toBe('2026-10-25')
    expect(lenses(ev({ start: '2026-10-25' }), fri)).toEqual(['week', 'weekend'])
    const sat = at('2026-03-28T12:00:00+02:00')
    expect(lenses(ev({ start: '2026-03-29' }), sat)).toEqual(['tomorrow', 'week', 'weekend'])
  })

  test('day arithmetic is calendar arithmetic', () => {
    const d = startOfDay(at('2026-03-28T12:00:00+02:00'))
    expect(dayKey(addDays(d, 1))).toBe('2026-03-29')
    expect(dayKey(addDays(d, 2))).toBe('2026-03-30')
    expect(daysBetween(d, addDays(d, 2))).toBe(2)
    expect(dayHeading('2026-03-30', at('2026-03-29T10:00:00+03:00'))).toMatch(/^Mâine/)
  })
})

describe('events earlier today', () => {
  const now = at('2026-08-19T15:00:00+03:00') // Wednesday afternoon
  const morning = ev({ id: 'm', start: '2026-08-19T10:00:00+03:00', hasTime: true })
  const evening = ev({ id: 'v', start: '2026-08-19T21:00:00+03:00', hasTime: true })
  const allDay = ev({ id: 'd', start: '2026-08-19' })

  test('a confirmed start time already past is not upcoming', () => {
    expect(hasStarted(morning, now)).toBe(true)
    expect(lenses(morning, now)).toEqual(['tonight']) // reachable today, in no forward lens
    expect(countsInView(morning, 'tonight', now)).toBe(false)
    expect(countsInView(morning, 'week', now)).toBe(false)
    expect(isNewToYou(morning, new Set(), {}, now)).toBe(false)
  })

  test('a date-only event stays eligible all day — its hour is unknown', () => {
    expect(hasStarted(allDay, at('2026-08-19T23:00:00+03:00'))).toBe(false)
    expect(countsInView(allDay, 'tonight', at('2026-08-19T23:00:00+03:00'))).toBe(true)
  })

  test('the stream keeps started events apart and does not count them', () => {
    const out = stream([morning, evening, allDay], 'tonight', now)
    expect(out.days[0].events.map((e) => e.id)).toEqual(['v', 'd'])
    expect(out.started.map((e) => e.id)).toEqual(['m'])
    expect(out.total).toBe(2)
  })

  test('an event later today is upcoming until its start time', () => {
    expect(hasStarted(evening, now)).toBe(false)
    expect(hasStarted(evening, at('2026-08-19T21:00:00+03:00'))).toBe(true)
  })

  test('crossing midnight: a 23:30 start is started at 23:45 and past the next morning', () => {
    const late = ev({ start: '2026-08-19T23:30:00+03:00', hasTime: true })
    expect(hasStarted(late, at('2026-08-19T23:45:00+03:00'))).toBe(true)
    expect(isPast(late, at('2026-08-20T00:30:00+03:00'))).toBe(true)
    // …and an event that STARTS after midnight belongs to the next day.
    const afterMidnight = ev({ start: '2026-08-20T00:30:00+03:00', hasTime: true })
    expect(lenses(afterMidnight, at('2026-08-19T23:00:00+03:00'))).toContain('tomorrow')
  })

  test('no end time is inferred: a started event is never declared over the same day', () => {
    expect(isPast(morning, at('2026-08-19T23:59:00+03:00'))).toBe(false)
  })
})

describe('multi-day and long runs', () => {
  const now = at('2026-08-19T15:00:00+03:00')

  test('a festival that began yesterday with a start time is still on today', () => {
    const fest = ev({ start: '2026-08-18T18:00:00+03:00', end: '2026-08-21', hasTime: true })
    expect(hasStarted(fest, now)).toBe(false)
    expect(lenses(fest, now)).toEqual(['tomorrow', 'tonight', 'week', 'weekend'])
    expect(stream([fest], 'tonight', now).days[0].key).toBe('2026-08-19')
  })

  test('an exhibition opened months ago is running until its closing day, inclusive', () => {
    const expo = ev({ start: '2026-05-01', end: '2026-08-19' })
    expect(isRunningNow(expo, now)).toBe(true)
    expect(isPast(expo, now)).toBe(false)
    expect(isPast(expo, at('2026-08-20T00:01:00+03:00'))).toBe(true)
  })

  test('a long run tagged as such but with no closing date does not vanish after opening night', () => {
    const open = ev({ start: '2026-07-03', signals: ['long-run'] })
    expect(isOpenEnded(open)).toBe(true)
    expect(isPast(open, now)).toBe(false)
    expect(isRunningNow(open, now)).toBe(true)
    expect(isLongRun(open)).toBe(true)
    expect(lensesFor(open, now).has('later')).toBe(false)
    expect(formatWhen(open, now)).toBe('din 3 iulie')
    // Its end is unknown, not invented: no deadline goes to Wanderlist.
    expect(spanOf(open).to).toEqual(spanOf(open).from)
    expect(expiryFor(open)).toBeNull()
    expect(daysLeft(open, now)).toBeNull()
  })

  test('an open-ended run that has not opened yet is "from", and reaches Later', () => {
    const soon = ev({ start: '2026-09-10', signals: ['long-run'] })
    expect(formatWhen(soon, now)).toBe('de pe 10 septembrie')
    expect(lensesFor(soon, now).has('later')).toBe(true)
    expect(isRunningNow(soon, now)).toBe(false)
  })

  test('a single date without the long-run tag is NOT treated as open-ended', () => {
    expect(isOpenEnded(ev({ start: '2026-07-03' }))).toBe(false)
    expect(isPast(ev({ start: '2026-07-03' }), now)).toBe(true)
  })

  test('an end before the start is ignored rather than producing a negative span', () => {
    const e = ev({ start: '2026-08-25', end: '2026-08-20' })
    expect(dayKey(spanOf(e).to)).toBe('2026-08-25')
  })

  test('days left and closing soon count Bucharest days, today inclusive', () => {
    const expo = ev({ start: '2026-06-01', end: '2026-08-23' })
    expect(daysLeft(expo, now)).toBe(4)
    expect(isClosingSoon(expo, now)).toBe(true)
    expect(isClosingSoon(ev({ start: '2026-06-01', end: '2026-10-01' }), now)).toBe(false)
    expect(daysLeft(ev({ start: '2026-09-01', end: '2026-10-01' }), now)).toBeNull() // not open yet
  })
})

describe('uncertain dates keep their uncertainty', () => {
  test('an uncertain dated event is still in its lenses — the card and detail say "approximate"', () => {
    const now = at('2026-08-19T15:00:00+03:00')
    const e = ev({ start: '2026-08-22', confidence: 'uncertain' })
    expect(e.confidence).toBe('uncertain')
    expect(lenses(e, now)).toEqual(['week', 'weekend'])
  })
})

describe('"What\'s new" judges "already happened" on Bucharest’s date', () => {
  test('at 01:00 in Bucharest, yesterday’s event leaving the pool is not "gone"', () => {
    const now = at('2026-08-19T22:00:00Z') // 01:00 on the 20th in Bucharest; UTC still says the 19th
    const before = toSnapshot([ev({ id: 'y', start: '2026-08-19' })])
    expect(diff(before, toSnapshot([]), { now }).changes).toEqual([])
  })

  test('a running exhibition leaving the pool IS news, though it opened long ago', () => {
    const now = at('2026-08-19T12:00:00+03:00')
    const before = toSnapshot([ev({ id: 'x', start: '2026-05-01', end: '2026-09-30' })])
    expect(diff(before, toSnapshot([]), { now }).changes.map((c) => c.kind)).toEqual(['gone'])
  })
})
