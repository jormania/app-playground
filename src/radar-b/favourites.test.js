import { describe, test, expect } from 'vitest'
import { isFavourite } from './favourites.js'
import { buildStream, emptyFilters } from './search.js'
import { sortForStream } from './signals.js'
import { normalizeEvent } from './model.js'

const NOW = new Date(2026, 7, 19, 10, 0)
const ev = (id, over) => normalizeEvent({ id, name: id, ...over })
const ids = (list) => list.map((e) => e.id)
const args = { filters: emptyFilters(), now: NOW, foldKept: true }

describe('the galleries that always lead', () => {
  test.each([
    'H\'art Gallery', 'H’art — Malmaison', 'Hart Gallery', 'H`ART', 'Galeria Posibilă', 'GALERIA POSIBILA, Popa Petre 6', 'Posibilă Gallery',
  ])('%s is one', (venue) => expect(isFavourite(ev('x', { venue }))).toBe(true))

  test.each([
    'HEARTH / Casa Kerim', 'Elite Art Gallery', 'Harta Muzeelor', 'O lume posibilă', '', undefined,
  ])('%s is not', (venue) => expect(isFavourite(ev('x', { venue }))).toBe(false))

  test('a show it organises elsewhere counts, a title that names it does not', () => {
    expect(isFavourite(ev('x', { venue: 'Casa Maria Lahovary', organizer: 'H’art Gallery' }))).toBe(true)
    expect(isFavourite(ev('Matters of H’art', { venue: 'Cărturești' }))).toBe(false)
  })

  test('leads its day, even with nothing else in its favour', () => {
    const day = { start: '2026-08-21T19:00', hasTime: true }
    const list = [
      ev('pick', { ...day, signals: ['recommended'] }),
      ev('gallery', { start: '2026-08-21', venue: 'Galeria Posibilă', confidence: 'uncertain', signals: ['mainstream', 'sold-out'], checked: '2026-07-01' }),
    ]
    expect(ids(sortForStream(list, NOW))).toEqual(['gallery', 'pick'])
  })

  const runs = [
    ev('closing', { start: '2026-08-01', end: '2026-08-22', signals: ['recommended'] }),
    ev('hart', { start: '2026-08-01', end: '2026-11-30', venue: 'H’art Gallery' }),
    ev('posibila', { start: '2026-08-01', end: '2026-10-30', venue: 'Galeria Posibilă' }),
  ]

  test('leads what is on for a while, by closing date among themselves', () => {
    expect(ids(buildStream(runs, { ...args, view: 'ahead' }).standing)).toEqual(['posibila', 'hart', 'closing'])
    const { days } = buildStream(runs, { ...args, view: 'running' })
    expect(ids(days.flatMap((d) => d.events))).toEqual(['posibila', 'hart', 'closing'])
  })

  test('still folds once kept, and still goes when hidden', () => {
    const [, hart, posibila] = runs
    const { standing, standingKept } = buildStream([{ ...hart, saved: true }, { ...posibila, dismissed: true }], { ...args, view: 'ahead' })
    expect([ids(standing), ids(standingKept)]).toEqual([[], ['hart']])
  })
})
