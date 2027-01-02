import { describe, expect, it } from 'vitest'
import type { Library, Title, Viewing } from '../domain'
import { askAll, learn, learnt, toAsk } from './details'

const today = '2026-04-01'
const META = { name: 'The Harbour', genres: ['Drama', 'Mystery'], country: 'Nowhere, Elsewhere', cast: ['Ann Nobody', 'Bo Nobody'], director: null, runtime: '50 min', status: 'Continuing', poster: 'https://images.metahub.space/poster/small/tt100001/img',
  videos: [{ season: 0, episode: 1, released: '2026-01-01' }, { season: 1, episode: 1, name: 'Low Tide', released: '2026-03-02T00:00:00.000Z' }, { season: 1, episode: 2, name: 'Episode 2', released: '2026-03-09T00:00:00.000Z' }, { season: 1, episode: 3, released: '2026-04-08T00:00:00.000Z' }, { season: 1, episode: 4, released: '2026-04-15T00:00:00.000Z' }] }
const T: Title = { id: 'tt100001', kind: 'series', title: 'The Harbour', imdb: 'tt100001', mine: {} }
const V: Viewing = { id: 'v1', title: T.id, at: '2026-03-10', season: 1, episode: 1, by: 'trakt' }
const NOBODY = async () => new Map()
const lib: Library = { titles: [T], viewings: [V] }

describe('what the catalogue says of a title', () => {
  it('is read as it is, with nothing made up', () => {
    const l = learnt(META, 'series', today)!
    expect(l.details).toEqual({ on: today, genres: ['Drama', 'Mystery'], countries: ['Nowhere', 'Elsewhere'], cast: ['Ann Nobody', 'Bo Nobody'], seasons: [2], next: { key: '1x3', day: '2026-04-08' }, later: [{ key: '1x4', day: '2026-04-15' }], running: true })
    expect(l.episodes.get('1x1')).toEqual({ day: '2026-03-02', name: 'Low Tide' })
    expect(l.episodes.get('1x2')).toEqual({ day: '2026-03-09' })
    expect(learnt({ name: 'x', cast: ['Cy O&apos;Nobody', 'D&#233; Nobody'] }, 'film', today)!.details.cast).toEqual(['Cy O’Nobody', 'Dé Nobody'])
    expect(learnt(null, 'film', today)).toBeNull()
    expect(learnt({ name: 'x', genre: 'N/A', runtime: 'soon', country: '' }, 'film', today)!.details).toEqual({ on: today })
  })
  it('goes to the title and its episodes, and a name you have stays', async () => {
    const got = await askAll(toAsk(lib, today), today, async () => META, NOBODY)
    const next = learn(lib, got, today)
    expect(next.titles[0]).toMatchObject({ minutes: 50, poster: META.poster, details: { seasons: [2], latest: { key: '1x2', day: '2026-03-09' } }, unsent: { facts: true } })
    expect(next.viewings[0]).toMatchObject({ name: 'Low Tide', released: '2026-03-02' })
  })
  it('is asked for once, and again of a series, sooner if it goes on', () => {
    const with_ = (details: Title['details'], t: Partial<Title> = {}) => toAsk({ titles: [{ ...T, ...t, details }], viewings: [{ ...V, released: '2026-03-02' }] }, '2027-04-01').length
    expect([with_(undefined), with_({ on: '2027-03-31', running: true }), with_({ on: '2027-03-20', running: true }), with_({ on: '2027-03-20' }), with_({ on: '2027-03-10' }), with_(undefined, { imdb: undefined })]).toEqual([1, 0, 1, 0, 1, 0])
  })
  it('asks for all of them when more is wanted than before', () => {
    const l: Library = { titles: [{ ...T, details: { on: today } }], viewings: [{ ...V, released: '2026-03-02' }] }
    expect([toAsk(l, today).length, toAsk(l, today, true).length]).toEqual([0, 1])
  })
  it('has the year, and the number an episode goes by in Stremio where Trakt counts the seasons otherwise', () => {
    const l = learnt({ name: 'x', releaseInfo: '1999-2026', videos: [{ season: 1, episode: 1, name: 'Low Tide', released: '1999-01-01' }, { season: 3, episode: 1, name: 'High Water', released: '2026-03-01' }, { season: 3, episode: 2, name: 'Twins', released: '2026-03-02' }, { season: 3, episode: 3, name: 'Twins', released: '2026-03-03' }] }, 'series', today)!
    const v = (id: string, name: string, episode: number): Viewing => ({ ...V, id, name, season: 2, episode })
    const next = learn({ titles: [T], viewings: [v('a', 'High Water', 1), v('b', 'Twins', 2), { ...v('c', 'High Water', 1), sure: true }] }, new Map([[T.id, l]]), today)
    expect(next.titles[0].year).toBe(1999)
    expect(next.viewings.map((x) => [x.season, x.episode, x.was])).toEqual([[3, 1, '2x1'], [2, 2, undefined], [2, 1, undefined]])
  })
  it('has the rest of the cast from Wikidata, after the leads, and a film’s director where the catalogue has none', async () => {
    const cast = async (all: string[]) => new Map(all.map((k) => [k, { cast: ['Cy Nobody', 'ann nobody', 'Di Nobody'], by: ['Ed Nobody'] }]))
    const of = async (t: Title, meta: unknown) => learn({ titles: [t], viewings: [] }, await askAll([t], today, async () => meta, cast), today).titles[0].details
    expect(await of(T, { ...META, writer: ['Flo Nobody'] })).toMatchObject({ cast: ['Ann Nobody', 'Bo Nobody', 'Cy Nobody', 'Di Nobody'], writers: ['Flo Nobody'] })
    expect((await of(T, META))?.by).toBeUndefined()
    expect(await of({ ...T, kind: 'film' }, { name: 'x' })).toMatchObject({ by: ['Ed Nobody'] })
    // Not in the catalogue at all: its people are known all the same, and nothing else is lost.
    expect(await of({ ...T, kind: 'film', details: { on: '2026-01-01', genres: ['Drama'] } }, null)).toMatchObject({ on: today, genres: ['Drama'], cast: ['Cy Nobody', 'ann nobody', 'Di Nobody'] })
  })
  it('keeps the cast it has when Wikidata doesn’t answer, and asks again about a film with only the leads', async () => {
    const t: Title = { ...T, details: { on: '2026-03-01', genres: ['Drama'], cast: ['Ann Nobody', 'Bo Nobody', 'Cy Nobody', 'Di Nobody'] } }
    const got = await askAll([t], today, async () => META, async () => { throw new Error('away') })
    expect(got.get(t.id)?.thin).toBe(true)
    expect(learn({ titles: [t], viewings: [V] }, got, today).titles[0].details?.cast).toHaveLength(4)
    const film = (cast: string[], on: string) => toAsk({ titles: [{ ...t, kind: 'film', details: { on, genres: ['Drama'], cast } }], viewings: [{ ...V, season: undefined, episode: undefined }] }, today).length
    expect([film(['a', 'b', 'c'], '2026-02-01'), film(['a', 'b', 'c'], '2026-03-20'), film(['a', 'b', 'c', 'd'], '2026-02-01')]).toEqual([1, 0, 0])
  })
  it('does without one that can’t be had', async () => {
    const got = await askAll([T], today, async () => { throw new Error('away') }, NOBODY)
    expect(learn(lib, got, today).titles[0].details?.genres).toBeUndefined()
  })
})
