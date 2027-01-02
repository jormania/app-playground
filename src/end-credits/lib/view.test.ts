import { describe, expect, it } from 'vitest'
import type { Library, Title, Viewing } from '../domain'
import { dayOf, gridOf } from './days'
import { byDay, diaryOf, find, inEvenings, itemOf, itemsOf, NO_FILTER, runOf, standing } from './view'
import { longestRun, reviewOf } from './year'

const T = (over: Partial<Title> = {}): Title => ({ id: 's', kind: 'series', title: 'The Harbour', aired: 10, mine: {}, ...over })
let n = 0
const V = (season: number | undefined, episode: number | undefined, at = '2026-03-02', over: Partial<Viewing> = {}): Viewing => ({ id: `v${++n}`, title: 's', at, ...(season === undefined ? {} : { season, episode }), by: 'trakt', ...over })
const run = (s: number, from: number, to: number, at = '2026-03-02') => Array.from({ length: to - from + 1 }, (_, i) => V(s, from + i, at))

describe('the day something counts for', () => {
  it('is the evening it began in, until four', () => {
    expect([dayOf('2026-03-07T23:10:00.000Z'), dayOf('2026-03-08T02:30:00.000Z'), dayOf('2026-03-08')]).toEqual(['2026-03-07', '2026-03-08', '2026-03-08'])
  })
  it('stands in whole weeks that begin on Monday', () => {
    const weeks = gridOf('2026-03')
    expect([weeks[0][0], weeks[0][6], weeks.at(-1)!.at(-1)]).toEqual(['2026-02-23', '2026-03-01', '2026-04-05'])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })
})
describe('a series', () => {
  it('tells what the app filled in from what was noted', () => {
    const i = itemOf(T({ aired: 20 }), [V(1, 1), V(1, 2, '2026-03-04', { by: 'app', about: true }), V(1, 3, '2026-03-04')], '2026-03-10')
    expect([i.filled.map((c) => c.key), i.seen]).toEqual([['1x2'], 3])
  })
  it('takes what came before the first one in the diary as watched, in its season and in no other', () => {
    const i = itemOf(T({ aired: 20, details: { on: '2026-03-01', seasons: [10, 10] } }), run(2, 3, 4), '2026-03-10')
    expect([i.before, i.seen, i.next, i.seasons[0].cells[0].state]).toEqual([2, 4, '2x5', 'unseen'])
    // Until you say so, or Stremio has them ticked.
    const marks = Object.fromEntries(Array.from({ length: 10 }, (_, n) => [`1x${n + 1}`, 'seen' as const]))
    expect(itemOf({ ...i.t, mine: { marks } }, i.viewings, '2026-03-10').seen).toBe(14)
    expect(itemOf({ ...i.t, stremio: { on: '2026-03-10', library: true, ticked: 12, ticks: '2x3-4 at 14' } }, i.viewings, '2026-03-10').seasons[0].cells[0].state).toBe('ticked')
  })
  it('may well begin with a late season, and goes on from there', () => {
    const i = itemOf(T({ aired: 64, details: { on: '2026-03-01', seasons: [13, 20, 15, 16] } }), run(4, 1, 2), '2026-03-10')
    expect([i.seen, i.next, i.state, i.filled.length]).toEqual([2, '4x3', 'watching', 0])
  })
  it('takes your word for one, seen or skipped', () => {
    const vs = [V(1, 1), V(1, 4)]
    const i = itemOf(T({ aired: 4, mine: { marks: { '1x2': 'seen', '1x3': 'skipped' } } }), vs, '2026-03-10')
    expect([i.filled.length, i.seen, i.state]).toEqual([0, 3, 'seen'])
    expect(standing(i)).toBe('3 of 4 episodes watched')
  })
  it('leaves the specials out of the count', () => { expect(itemOf(T(), [V(0, 7), V(0, 2), V(1, 1)], '2026-03-10')).toMatchObject({ seen: 1, filled: [] }) })
  it('is being watched, then left open once it is quiet, unless you say otherwise', () => {
    const of = (says?: 'dropped' | 'watching', today = '2026-08-01') => itemOf(T({ mine: { says } }), run(1, 1, 3), today).state
    expect([of(undefined, '2026-03-20'), of(), of('watching'), of('dropped')]).toEqual(['watching', 'left', 'watching', 'dropped'])
  })
  it('goes on again when new episodes come out', () => {
    expect(itemOf(T({ aired: 3 }), run(1, 1, 3), '2026-08-01').state).toBe('seen')
    expect(itemOf(T({ aired: 5 }), run(1, 1, 3), '2026-08-01').state).toBe('left')
  })
  it('doesn’t count what you took out', () => { expect(itemOf(T(), [V(1, 1), V(1, 2, '2026-03-03', { out: true })], '2026-03-10').seen).toBe(1) })
})
describe('a film', () => {
  const film = T({ id: 'f', kind: 'film', title: 'A Cold Coast', aired: undefined })
  it('is seen, left part way, or waiting', () => {
    expect(itemOf(film, [V(undefined, undefined)], '2026-03-10').state).toBe('seen')
    expect(itemOf({ ...film, left: { percent: 40, at: '2026-03-01' } }, [], '2026-03-10').state).toBe('left')
    expect(itemOf({ ...film, left: { percent: 2, at: '2026-03-01' } }, [], '2026-03-10').state).toBe('waiting')
  })
})

const LIB: Library = {
  titles: [T({ details: { on: '2026-03-01', genres: ['Drama'], countries: ['Nowhere'], by: ['Ann Nobody'] } }), T({ id: 'f', kind: 'film', title: 'Apă rece', aired: undefined, minutes: 90 })],
  viewings: [...run(1, 1, 5), V(undefined, undefined, '2026-03-02', { title: 'f', where: 'Cinema Aurora' }), V(undefined, undefined, '2026-04-09', { title: 'f' }), ...run(1, 6, 9, '2026-03-03'), V(1, 2, '2025-12-30')],
}
describe('the diary', () => {
  it('puts five in a row on one line', () => {
    const day = byDay(diaryOf(LIB)).get('2026-03-02')!
    expect(inEvenings(day).map((e) => [e.t.title, runOf(e.of.map((s) => s.v))])).toEqual([['Apă rece', ''], ['The Harbour', 'S1 E1 to E5']])
  })
  it('finds by name without accents, by place, and what was seen again', () => {
    const items = itemsOf(LIB, '2026-05-01')
    const ids = (f: object) => find(items, { ...NO_FILTER, ...f }).map((i) => i.t.id)
    expect([ids({ query: 'apa' }), ids({ query: 'aurora' }), ids({ where: 'Cinema Aurora' }), ids({ only: 'again' }), ids({ query: 'nobody' }), ids({ genre: 'Drama' })]).toEqual([['f'], ['f'], ['f'], ['f', 's'], ['s'], ['s']])
  })
  it('sums up a year, and says which days it covers', () => {
    const r = reviewOf(diaryOf(LIB), itemsOf(LIB, '2026-05-01'), '2026', '2026-05-01')
    expect(r.figures.map((f) => f.n)).toEqual(['2', '9', '3'])
    expect([r.from, r.to, r.whole]).toEqual(['2026-01-01', '2026-05-01', false])
    expect(r.says.join(' ')).toContain('You rewatched Apă rece.')
    expect(r.places).toEqual([{ where: 'Cinema Aurora', n: 1 }])
  })
  it('doesn’t take what it filled in for a full evening', () => {
    const lib = { ...LIB, viewings: [V(1, 1, '2026-03-02'), ...Array.from({ length: 6 }, (_, i) => V(1, i + 2, '2026-03-05', { by: 'app', about: true })), V(1, 8, '2026-03-05')] }
    expect(reviewOf(diaryOf(lib), itemsOf(lib, '2026-05-01'), '2026', '2026-05-01').says.join(' ')).not.toMatch(/fullest day|three or more/)
  })
  it('sums up all the years at once', () => { expect(reviewOf(diaryOf(LIB), itemsOf(LIB, '2026-05-01'), 'all', '2026-05-01').figures[1].n).toBe('10') })
  it('knows the longest run', () => { expect(longestRun(['2026-03-30', '2026-01-01', '2026-03-29', '2026-03-31'])).toEqual({ n: 3, from: '2026-03-29', to: '2026-03-31' }) })
})
