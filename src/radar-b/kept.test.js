import { describe, test, expect } from 'vitest'
import { buildStream, emptyFilters } from './search.js'
import { closesIn } from './dates.js'
import { toLedger, weekAhead } from './week.js'
import { countByDay } from '../city/ledger.js'
import { normalizeEvent } from './model.js'

const NOW = new Date(2026, 7, 19, 10, 0)
const ev = (id, over) => normalizeEvent({ id, name: id, ...over })
const ids = (list) => list.map((e) => e.id)
const t = (key, vars) => `${key} ${vars?.n ?? ''}`
const args = { view: 'ahead', filters: emptyFilters(), now: NOW, foldKept: true }

describe('what is already in Wanderlist', () => {
  const pool = [
    ev('new', { start: '2026-08-21T19:00', hasTime: true }),
    ev('mine', { start: '2026-08-21T20:00', hasTime: true, saved: true }),
    ev('mine too', { start: '2026-08-22T20:00', hasTime: true, saved: true }),
  ]

  test('is set apart under its day, and counted on its own', () => {
    const { days, total, kept } = buildStream(pool, args)
    expect(days.map((d) => [d.key, ids(d.events), ids(d.kept)])).toEqual([
      ['2026-08-21', ['new'], ['mine']], ['2026-08-22', [], ['mine too']],
    ])
    expect([total, kept]).toEqual([1, 2])
  })

  test('stays in the list when nothing is folded, as in a search', () => {
    const { days, total, kept } = buildStream(pool, { ...args, foldKept: false })
    expect(days.map((d) => d.events.length)).toEqual([2, 1])
    expect([total, kept]).toEqual([3, 0])
  })

  test('leaves its day in the week row with no bar and a way in', () => {
    const week = weekAhead(pool, { ...args, t, lang: 'en' })
    expect(week.find((d) => d.date === '2026-08-22')).toMatchObject({ count: 0, kept: 1 })
    expect(week.find((d) => d.date === '2026-08-22').title).toContain('1 already in Wanderlist')
  })

  test('is not counted for the other apps, which list it themselves', () => {
    expect([...countByDay(toLedger(pool, NOW))]).toEqual([['2026-08-21', 1]])
  })
})

describe('what is on for a while', () => {
  const run = (id, end, over) => ev(id, { start: '2026-07-01', end, ...over })

  test('goes by what closes first, no known end last', () => {
    const { standing, standingKept } = buildStream([
      run('open', null, { signals: ['long-run'] }), run('november', '2026-11-01'), run('soon', '2026-08-30'),
      run('kept late', '2026-12-01', { saved: true }), run('kept soon', '2026-08-25', { saved: true }),
    ], args)
    expect(ids(standing)).toEqual(['soon', 'november', 'open'])
    expect(ids(standingKept)).toEqual(['kept soon', 'kept late'])
  })

  test('takes the closing date from Wanderlist when Radar has none', () => {
    expect(closesIn(run('a', '2026-08-25'), NOW)).toBe(6)
    const known = run('b', null, { signals: ['long-run'] })
    expect(closesIn(known, NOW)).toBe(null)
    expect(closesIn({ ...known, dateExpiring: '2026-08-29' }, NOW)).toBe(10)
    // A day already gone is not a closing date.
    expect(closesIn({ ...known, dateExpiring: '2026-08-01' }, NOW)).toBe(null)
  })
})
