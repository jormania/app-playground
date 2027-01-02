import { describe, expect, it } from 'vitest'
import { EMPTY, type Library } from '../domain'
import { anExport, COAST, ep, film, HARBOUR, HISTORY, LANTERN, paused } from './fixtures/trakt'
import { takeExport, takeStremio } from './merge'
import { itemFrom, type StremioItem } from './stremio'
import { readExport } from './trakt'

const take = async (lib: Library, history: unknown[] = HISTORY, more = {}) => takeExport(lib, await readExport(anExport(history, more)))

describe('an export brought in', () => {
  it('makes one viewing of two sittings', async () => {
    const { library: l, brought: b } = await take(EMPTY)
    expect(l.viewings).toHaveLength(6)
    expect(l.viewings.find((v) => v.episode === 5)?.trakt).toEqual([5, 6])
    expect(b).toMatchObject({ viewings: 6, films: 2, episodes: 4, joined: 1, titles: 3, from: '2026-03-01', to: '2026-03-07' })
  })
  it('changes nothing the second time, and adds only what is new after that', async () => {
    const one = (await take(EMPTY)).library
    const two = await take(one)
    expect(two.library).toEqual(one)
    expect(two.brought).toMatchObject({ viewings: 0, joined: 0, titles: 0 })
    const three = await take(one, [...HISTORY, ep(20, '2026-03-20T20:00:00Z', HARBOUR, 1, 6)])
    expect(three.brought).toMatchObject({ viewings: 1, episodes: 1 })
  })
  it('keeps a film seen again weeks later as a second time', async () => {
    const { library } = await take(EMPTY, [...HISTORY, film(30, '2026-05-01T19:00:00Z', COAST)])
    expect(library.viewings.filter((v) => v.title === 'tt200001')).toHaveLength(2)
  })
  it('doesn’t bring back what you said doesn’t count, and touches nothing of yours', async () => {
    const one = (await take(EMPTY)).library
    const mine: Library = { titles: one.titles.map((t) => ({ ...t, mine: { says: 'dropped', note: 'Too slow' } })), viewings: one.viewings.map((v) => (v.id === 't1' ? { ...v, out: true } : v)) }
    const { library } = await take(mine)
    expect(library.viewings.find((v) => v.id === 't1')?.out).toBe(true)
    expect(library.titles.every((t) => t.mine.note === 'Too slow')).toBe(true)
  })
  it('knows a film you added by hand, and takes that evening for the same one', async () => {
    const own: Library = { titles: [{ id: 'own-1', kind: 'film', title: 'Cold Coast', year: 1991, mine: {} }], viewings: [{ id: 'h1', title: 'own-1', at: '2026-03-01', where: 'Cinema Aurora', by: 'hand' }] }
    const { library } = await take(own, [HISTORY[0]])
    expect(library.titles).toHaveLength(2 - 1)
    expect(library.titles[0]).toMatchObject({ id: 'own-1', imdb: 'tt200001' })
    expect(library.viewings).toMatchObject([{ id: 'h1', where: 'Cinema Aurora', trakt: [1] }])
  })
  it('notes where you stopped, unless you went on and finished it', async () => {
    const left = { 'watched-playback.json': [
      paused('2026-03-10T20:00:00.000Z', 40, { type: 'episode', episode: { season: 1, number: 6 }, show: HARBOUR }), paused('2026-02-28T20:00:00.000Z', 55, { type: 'movie', movie: COAST }),
      paused('2026-03-09T20:00:00.000Z', 12, { type: 'episode', episode: { season: 1, number: 1 }, show: LANTERN }),
    ] }
    const { library } = await take(EMPTY, HISTORY, left)
    const of = (id: string) => library.titles.find((t) => t.id === id)?.left
    expect(of('tt100001')).toMatchObject({ percent: 40, season: 1, episode: 6 })
    expect(of('tt200001')).toBeUndefined()
    expect(of('tt100002')).toMatchObject({ percent: 12 })
    const after = await take(library, [...HISTORY, ep(21, '2026-03-11T20:00:00Z', HARBOUR, 1, 6)], left)
    expect(after.library.titles.find((t) => t.id === 'tt100001')?.left).toBeUndefined()
  })
})

const item = async (over: object = {}, state: object = {}) => (await itemFrom({ _id: 'tt200001', name: 'A Cold Coast', type: 'movie', poster: 'https://p/1', _ctime: '2026-01-05T10:00:00Z', removed: false, temp: false, state: { duration: 5_400_000, timeOffset: 0, timesWatched: 1, lastWatched: '2026-03-01T19:00:00Z', ...state }, ...over }, '2026-04-01')) as StremioItem
describe('Stremio’s library brought in', () => {
  it('lends a poster and a running time, and makes no viewing the first time', async () => {
    const one = (await take(EMPTY)).library
    const { library, added } = takeStremio(one, [await item()])
    expect(added).toBe(0)
    expect(library.viewings).toEqual(one.viewings)
    expect(library.titles.find((t) => t.id === 'tt200001')).toMatchObject({ minutes: 90, poster: 'https://p/1', stremio: { library: true, watched: true } })
  })
  it('has nothing to send where nothing changed but the day', async () => {
    const i = await item()
    const sent = takeStremio(EMPTY, [i]).library.titles.map((t) => ({ ...t, unsent: undefined }))
    const again = takeStremio({ titles: sent, viewings: [] }, [{ ...i, stremio: { ...i.stremio, on: '2026-05-01' } }])
    expect(again.library.titles[0].unsent).toBeUndefined()
  })
  it('takes a film that is there twice, once by a number that isn’t IMDb’s, for one, with or without a year', async () => {
    const was = (await take(EMPTY)).library
    for (const year of [undefined, '2021']) {
      const both = async (last: string) => [await item({ _id: 'tmdb:7', name: 'Low Water', year }, { lastWatched: `${last}:00Z` }), await item({ _id: 'tt300001', name: 'Low Water', year }, { lastWatched: `${last}:59Z` })]
      const twice = await both('2026-03-28T20:41')
      const { library, added } = takeStremio(was, twice)
      expect([added, library.titles.filter((t) => t.title === 'Low Water').map((t) => t.id)]).toEqual([1, ['tt300001']])
      expect(library.viewings.every((v) => library.titles.some((t) => t.id === v.title))).toBe(true)
      // A second row made before this was known goes, as nothing hangs on it.
      const [{ going: _, ...old }] = twice
      const sent = { ...library, titles: [...library.titles, { ...old, mine: {}, notionId: 'row' }] }
      expect(takeStremio(sent, twice).library.titles.find((t) => t.id === 'tmdb:7')).toMatchObject({ gone: true })
    }
    // Two films of one name, added on different days, stay two.
    const other = [await item({ _id: 'tmdb:8', name: 'Low Water', _ctime: '2026-02-01T10:00:00Z' }), await item({ _id: 'tt300001', name: 'Low Water' })]
    expect(takeStremio(was, other).added).toBe(2)
  })
  it('leaves out what was only opened, and lets go of what left the library there', async () => {
    const opened = await item({ _id: 'tt9', name: 'Opened', removed: true, temp: true }, { timesWatched: 0, flaggedWatched: 0 })
    const waits = await item({ _id: 'tt8', name: 'Waits' }, { timesWatched: 0 })
    const { library, added } = takeStremio(EMPTY, [opened, waits])
    expect([added, library.titles.map((t) => t.title)]).toEqual([1, ['Waits']])
    expect(takeStremio(library, []).library.titles).toEqual([])
    const sent = { ...library, titles: library.titles.map((t) => ({ ...t, notionId: 'row' })) }
    expect(takeStremio(sent, []).library.titles[0]).toMatchObject({ gone: true })
  })
})
