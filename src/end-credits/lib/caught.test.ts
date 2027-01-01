import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { EMPTY, type Library } from '../domain'
import { ticksOf } from './caught'
import { anExport, ep, HARBOUR } from './fixtures/trakt'
import { takeExport, takeStremio } from './merge'
import { itemFrom, type StremioItem } from './stremio'
import { readExport } from './trakt'

/** A series of two seasons, five and ten long, with two specials in front, as its catalogue orders them. */
const place = (s: number, e: number) => 2 + (s === 2 ? 5 : 0) + e - 1
const field = (eps: [number, number][]) => {
  const bits = new Uint8Array(3)
  for (const [s, e] of eps) { const i = place(s, e); bits[i >> 3] |= 1 << (i & 7) }
  const [s, e] = [...eps].sort((a, b) => place(...a) - place(...b)).at(-1)!
  return `tt100001:${s}:${e}:${place(s, e) + 1}:${deflateSync(bits).toString('base64')}`
}
const upTo = (s: number, e: number): [number, number][] => [...(s === 2 ? Array.from({ length: 5 }, (_, i): [number, number] => [1, i + 1]) : []), ...Array.from({ length: e }, (_, i): [number, number] => [s, i + 1])]
const series = async (on: string, eps: [number, number][], state: object, more: object = {}) => (await itemFrom({ _id: 'tt100001', name: 'The Harbour', type: 'series', _ctime: '2026-01-05T10:00:00Z', state: { watched: eps.length ? field(eps) : '', duration: 2_400_000, timeOffset: 1, timesWatched: eps.length, ...state }, ...more }, on)) as StremioItem
const film = async (on: string, state: object, more: object = {}) => (await itemFrom({ _id: 'tt200001', name: 'A Cold Coast', type: 'movie', _ctime: '2026-01-05T10:00:00Z', state: { duration: 5_400_000, timeOffset: 0, timesWatched: 0, flaggedWatched: 0, ...state }, ...more }, on)) as StremioItem
const then = (items: StremioItem[], lib: Library = EMPTY) => takeStremio(lib, items).library
const said = (lib: Library) => lib.viewings.map((v) => [v.season && `${v.season}x${v.episode}`, v.at, v.about && 'about'].filter(Boolean).join(' '))

describe('what was watched at Stremio since', () => {
  it('names the ticks of the latest season from the last one', async () => {
    const i = await series('2026-04-01', [[1, 1], [2, 1], [2, 2], [2, 4]], {})
    expect(i.stremio).toMatchObject({ ticked: 4, ticks: '2x1-2,4 at 11', plays: 4 })
    expect(ticksOf(i.stremio.ticks)).toEqual({ season: 2, eps: [1, 2, 4], upTo: 11 })
  })
  it('takes nothing from a first reading', async () => {
    expect(then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-04-01T18:00:00Z' })]).viewings).toEqual([])
  })
  it('gives the newest episode its moment, and the others the day where it can only be that', async () => {
    const was = then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-03-20T18:00:00Z', video_id: 'tt100001:2:4' })])
    const now = await series('2026-04-02', upTo(2, 5), { lastWatched: '2026-04-01T19:30:00Z', video_id: 'tt100001:2:6' })
    const { library, seen } = takeStremio(was, [now], '2026-04-01T09:00:00.000Z')
    expect(seen).toHaveLength(2)
    expect(said(library)).toEqual(['2x4 2026-04-01', '2x5 2026-04-01T19:30:00.000Z'])
    expect(library.viewings[0]).toMatchObject({ title: 'tt100001', by: 'stremio', unsent: true })
    // Asked again, or on another device that has the same rows: nothing more.
    expect(takeStremio(library, [now]).seen).toEqual([])
  })
  it('says around a day for what lies days back, and nothing of what lies further', async () => {
    const was = then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-03-20T18:00:00Z' })])
    const near = await series('2026-04-04', upTo(2, 5), { lastWatched: '2026-04-03T19:30:00Z', video_id: 'tt100001:2:6' })
    expect(said(then([near], was))).toEqual(['2x4 2026-04-03 about', '2x5 2026-04-03T19:30:00.000Z'])
    const far = await series('2026-04-20', upTo(2, 5), { lastWatched: '2026-04-19T19:30:00Z', video_id: 'tt100001:2:6' })
    expect(said(then([far], was))).toEqual(['2x5 2026-04-19T19:30:00.000Z'])
  })
  it('doesn’t give an episode the moment of the next one you began', async () => {
    const was = then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-03-20T18:00:00Z' })])
    const now = await series('2026-04-03', upTo(2, 4), { lastWatched: '2026-04-02T20:00:00Z', video_id: 'tt100001:2:5', timeOffset: 600_000 })
    expect(said(then([now], was))).toEqual(['2x4 2026-04-02 about'])
  })
  it('doesn’t believe ticks that were only pressed', async () => {
    const was = then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-03-20T18:00:00Z' })])
    const pressed = await series('2026-04-02', upTo(2, 9), { lastWatched: '2026-04-02T18:00:00Z', timesWatched: 9 })
    expect(then([pressed], was).viewings).toEqual([])
  })
  it('follows a season to its end and into the next', async () => {
    const was = then([await series('2026-04-01', upTo(1, 3), { lastWatched: '2026-03-31T18:00:00Z' })])
    const now = await series('2026-04-02', upTo(2, 1), { lastWatched: '2026-04-01T21:00:00Z', video_id: 'tt100001:2:2' })
    expect(said(takeStremio(was, [now], '2026-04-01T09:00:00.000Z').library)).toEqual(['1x4 2026-04-01', '1x5 2026-04-01', '2x1 2026-04-01T21:00:00.000Z'])
  })
  it('adds a film that was played, and not one that was marked', async () => {
    const was = then([await film('2026-04-01', {})])
    expect(said(then([await film('2026-04-02', { timesWatched: 1, flaggedWatched: 1, lastWatched: '2026-04-01T20:10:00Z' })], was))).toEqual(['2026-04-01T20:10:00.000Z'])
    expect(then([await film('2026-04-02', { timesWatched: 1, lastWatched: '2026-04-01T20:10:00Z' })], was).viewings).toEqual([])
  })
  it('adds a film Stremio had from before, on its day, once, and not from before the diary', async () => {
    const diary: Library = { titles: [{ id: 'x', kind: 'film', title: 'Low Tide', mine: {} }], viewings: [{ id: 'v', title: 'x', at: '2026-03-01', by: 'trakt' }] }
    const played = (lastWatched: string) => film('2026-04-02', { timesWatched: 1, flaggedWatched: 1, lastWatched }, { removed: true })
    const got = then([await played('2026-04-01T20:10:00Z')], diary)
    expect(said(got)).toEqual(['2026-03-01', '2026-04-01T20:10:00.000Z'])
    // Taken out, it stays out.
    expect(said(then([await played('2026-04-01T20:10:00Z')], { ...got, viewings: diary.viewings }))).toEqual(['2026-03-01'])
    expect(said(then([await played('2026-01-20T20:10:00Z')], diary))).toEqual(['2026-03-01'])
    expect(said(then([await film('2026-04-02', { timesWatched: 1, lastWatched: '2026-04-01T20:10:00Z' })], diary))).toEqual(['2026-03-01'])
  })
  it('knows a title that came to the library since from one that was merely put back', async () => {
    const was = then([await film('2026-04-01', {})])
    const state = { lastWatched: '2026-04-01T18:00:00Z', video_id: 'tt100001:1:3' }
    expect(said(then([await series('2026-04-02', upTo(1, 2), state, { _ctime: '2026-04-01T16:00:00Z' })], was))).toEqual(['1x1 2026-04-01 about', '1x2 2026-04-01T18:00:00.000Z'])
    expect(then([await series('2026-04-02', upTo(1, 2), state)], was).viewings).toEqual([])
  })
  it('leaves alone what the diary has already, whatever you said of it', async () => {
    const was = then([await series('2026-04-01', upTo(2, 3), { lastWatched: '2026-03-20T18:00:00Z' })])
    const held: Library = { ...was, viewings: [{ id: 't1', title: 'tt100001', at: '2026-04-01T19:00:00.000Z', season: 2, episode: 4, by: 'trakt', trakt: [1], out: true }] }
    expect(then([await series('2026-04-02', upTo(2, 4), { lastWatched: '2026-04-01T19:30:00Z' })], held).viewings).toEqual(held.viewings)
  })
  it('takes Trakt’s minute for its own when the export comes', async () => {
    const was = then([await series('2026-04-01', upTo(1, 1), { lastWatched: '2026-03-20T18:00:00Z' })])
    const now = then([await series('2026-04-04', upTo(1, 3), { lastWatched: '2026-04-03T19:30:00Z' })], was)
    expect(now.viewings).toHaveLength(2)
    const { library, brought } = takeExport(now, await readExport(anExport([ep(50, '2026-04-02T20:00:00.000Z', HARBOUR, 1, 2)])))
    expect(brought).toMatchObject({ viewings: 0, joined: 1 })
    expect(library.viewings[0]).toMatchObject({ at: '2026-04-02T20:00:00.000Z', by: 'trakt', trakt: [50] })
    expect(library.viewings[0].about).toBeUndefined()
  })
})
