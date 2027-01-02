import { describe, expect, it } from 'vitest'
import type { OnStremio, Title, Viewing } from '../domain'
import { sumProps, sumsHold } from '../store/schema'
import { fitting, goingWords, listOf, onlyMarked, partWay, saying, shelves, undated, upNext, type Part } from './shelf'
import { itemOf, NO_FILTER } from './view'

const on = (over: Partial<OnStremio> = {}): OnStremio => ({ on: '2026-06-01', library: true, last: '2026-05-10T19:00:00.000Z', percent: 40, resume: true, ...over })
const film = (stremio: OnStremio, mine: Title['mine'] = {}, at?: string) => itemOf({ id: 'f', kind: 'film', title: 'A Cold Coast', mine, stremio }, at ? [{ id: 'v', title: 'f', at, by: 'trakt' }] : [], '2026-06-01')
const series = (stremio: OnStremio, eps: number, at = '2026-05-10', mine: Title['mine'] = {}) => itemOf({ id: 's', kind: 'series', title: 'The Harbour', aired: 8, mine, stremio }, Array.from({ length: eps }, (_, n): Viewing => ({ id: `v${n}`, title: 's', at, season: 1, episode: n + 1, by: 'trakt' })), '2026-06-01')
const where = (i: ReturnType<typeof film>) => { const s = shelves([i]); return (['going', 'watched', 'unwatched', 'dropped'] as const).filter((k) => s[k].length).join() }

it('goes on with what Stremio does, and not with what you dropped', () => {
  expect(where(film(on()))).toBe('going')
  expect(where(film(on({ percent: 3 })))).toBe('going')
  expect(where(film(on({ resume: undefined })))).toBe('unwatched')
  expect(where(film(on(), { says: 'dropped' }))).toBe('dropped')
  expect(where(film(on({ library: false }), { says: 'dropped' }))).toBe('dropped')
  expect(where(series(on({ at: '1x3', ticked: 2, ticks: '1x1-2 at 2' }), 0, undefined, { says: 'dropped' }))).toBe('dropped')
})
it('nor with what you finished since, until you begin it again', () => {
  expect(where(film(on(), {}, '2026-05-10'))).toBe('watched')
  expect(where(film(on(), {}, '2026-02-01'))).toBe('going')
  expect(where(series(on({ at: '1x8' }), 8))).toBe('watched')
})
it('has a series between two episodes, which Stremio puts at the beginning of the next', () => {
  const i = series(on({ at: '1x3', percent: undefined, ticked: 2 }), 2)
  expect([where(i), upNext(i), partWay(i)]).toEqual(['going', '1x3', undefined])
  const mid = series(on({ at: '1x3', ticked: 2 }), 2)
  expect([upNext(mid), partWay(mid)]).toEqual(['1x3', 40])
  // Watched since, somewhere else: how far in it stands there says nothing.
  expect(partWay(series(on({ at: '1x3' }), 3))).toBeUndefined()
})
it('has as watched what you looked up and watched, in the library or not', () => {
  const i = film(on({ library: false, resume: undefined, percent: undefined, watched: true }))
  expect([where(i), i.state]).toEqual(['watched', 'seen'])
  expect(where(film(on({ library: false, resume: undefined, percent: undefined })))).toBe('')
  const all = series(on({ resume: undefined, percent: undefined, ticked: 8 }), 0)
  expect([where(all), all.state, all.seen]).toEqual(['watched', 'seen', 8])
  const some = series(on({ resume: undefined, percent: undefined, ticked: 3, last: '2026-01-02T10:00:00.000Z' }), 0)
  expect([where(some), some.state, some.seen]).toEqual(['watched', 'left', 3])
})
const quiet = { resume: undefined, percent: undefined }
it('gives one answer on every page for what was only marked as watched', () => {
  // Marked by hand in Stremio: watched, and the day it was marked says nothing of when.
  const marked = film(on({ ...quiet, watched: true, through: undefined }))
  expect([where(marked), marked.state, saying(marked), onlyMarked(marked)]).toEqual(['watched', 'seen', 'Watched', true])
  // A series marked as a whole, which Stremio has no episodes of.
  const whole = series(on({ ...quiet, plays: 1, watched: true }), 0)
  expect([where(whole), whole.state, saying(whole)]).toEqual(['watched', 'seen', 'Watched'])
  // And one with its episodes ticked there, next to a few that are in the diary.
  const ticks = series(on({ ...quiet, ticked: 8, ticks: '1x1-8 at 8' }), 2)
  expect([where(ticks), ticks.seen, saying(ticks), undated(ticks)]).toEqual(['watched', 8, 'All 8 episodes watched', ['1x3', '1x4', '1x5', '1x6', '1x7', '1x8']])
  // Looked up and never begun.
  expect(saying(film(on({ ...quiet })))).toBe('Not watched')
})
it('says where you go on in the same words everywhere', () => {
  expect(goingWords(film(on()))).toBe('40% watched')
  expect(goingWords(series(on({ at: '1x3', ticked: 2 }), 2))).toBe('S1 E3, 40% watched')
  expect(goingWords(series(on({ at: '1x3', percent: undefined, ticked: 2 }), 2))).toBe('Next: S1 E3')
})
it('notices a row in Notion that says something else, and not one that is right', () => {
  const i = film(on({ ...quiet, watched: true }))
  const page = (p: Record<string, unknown>) => ({ properties: p }) as never
  const right = sumProps(i) as Record<string, unknown>
  expect(sumsHold(page(right), i)).toBe(true)
  expect(sumsHold(page({ ...right, Status: { select: { name: 'Not started' } } }), i)).toBe(false)
})
describe('the library, as Stremio has it', () => {
  const of = (id: string, title: string, kind: Title['kind'], stremio: Partial<OnStremio>, vs: string[] = [], more: Partial<Title> = {}) => itemOf({ id, kind, title, mine: {}, stremio: on({ ...quiet, ...stremio }), ...more }, vs.map((at, n): Viewing => ({ id: `${id}${n}`, title: id, at, by: 'trakt', ...(kind === 'series' ? { season: 1, episode: n + 1 } : {}) })), '2026-06-01')
  const items = [
    of('a', 'Anchor', 'film', { last: '2026-05-01T10:00:00.000Z', added: '2026-05-01' }),
    of('b', 'Beacon', 'series', { last: '2026-04-01T20:00:00.000Z', added: '2026-03-01' }, ['2026-03-31', '2026-04-01'], { aired: 2, details: { on: '2026-05-01', genres: ['Drama'], latest: { key: '1x2', day: '2026-04-01' }, next: { key: '2x1', day: '2026-05-30' } } }),
    of('c', 'Cove', 'film', { last: '2026-05-20T20:00:00.000Z', watched: true }, ['2026-05-20']),
    of('d', 'Dune Grass', 'film', { library: false, last: '2026-05-25T20:00:00.000Z', watched: true }, ['2026-05-25']),
  ]
  const ids = (f: Partial<typeof NO_FILTER>, part: Part = 'all') => listOf(items, { ...NO_FILTER, ...f }, part).map((i) => i.t.id).join('')
  it('holds all that was kept there, watched or not, the last one on first', () => {
    expect([ids({}), ids({ kind: 'film' }), ids({ kind: 'series' })]).toEqual(['cab', 'ca', 'b'])
  })
  it('goes by what was watched, added or came out last, or by name', () => {
    expect(fitting(items, NO_FILTER, 'all').asks.sorts).toEqual(['recent', 'added', 'news', 'title'])
    expect([ids({ sort: 'added' }), ids({ sort: 'news' }), ids({ sort: 'title' })]).toEqual(['abc', 'bca', 'abc'])
    // What was announced when it was looked up, and has come out since.
    expect(items[1].latest).toEqual({ key: '2x1', day: '2026-05-30' })
  })
  it('is asked only what a section can answer, and what was asked is there again when you go back', () => {
    expect(fitting(items, NO_FILTER, 'unwatched').asks).toEqual({ genres: [], sorts: [] })
    const asked = { ...NO_FILTER, sort: 'added' as const, genre: 'Drama' }
    expect([fitting(items, asked, 'watched').filter, fitting(items, asked, 'all').filter].map((f) => [f.sort, f.genre])).toEqual([['recent', 'Drama'], ['added', 'Drama']])
    expect(fitting(items, { ...asked, kind: 'film' }, 'all').filter.genre).toBe('')
  })
  it('can be sorted in every section, before the days of the episodes are known too', () => {
    const two = (state: 'going' | 'watched' | 'unwatched' | 'dropped') => ['x', 'y'].map((id) => of(id, id, 'series', { added: '2026-05-01', ...(state === 'going' ? { resume: true, percent: 40, last: '2026-05-10T19:00:00.000Z' } : {}) }, state === 'watched' ? ['2026-05-01'] : [], { aired: state === 'watched' ? 1 : 8, mine: state === 'dropped' ? { says: 'dropped' } : {} }))
    for (const part of ['going', 'watched', 'unwatched', 'dropped'] as const) {
      expect(listOf(two(part), NO_FILTER, part)).toHaveLength(2)
      expect(fitting(two(part), NO_FILTER, part).asks.sorts).toEqual(['recent', 'title'])
    }
  })
  it('is searched as a whole', () => { expect(ids({ query: 'dune' })).toBe('d') })
})
