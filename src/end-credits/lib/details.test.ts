import { describe, expect, it } from 'vitest'
import type { Library, Title, Viewing } from '../domain'
import { askAll, learn, learnt, toAsk } from './details'

const today = '2026-04-01'
const META = { name: 'The Harbour', genres: ['Drama', 'Mystery'], country: 'Nowhere, Elsewhere', cast: ['Ann Nobody', 'Bo Nobody'], director: null, runtime: '50 min', status: 'Continuing', poster: 'https://images.metahub.space/poster/small/tt100001/img',
  videos: [{ season: 0, episode: 1, released: '2026-01-01' }, { season: 1, episode: 1, name: 'Low Tide', released: '2026-03-02T00:00:00.000Z' }, { season: 1, episode: 2, name: 'Episode 2', released: '2026-03-09T00:00:00.000Z' }, { season: 1, episode: 3, released: '2026-04-08T00:00:00.000Z' }, { season: 1, episode: 4, released: '2026-04-15T00:00:00.000Z' }] }
const T: Title = { id: 'tt100001', kind: 'series', title: 'The Harbour', imdb: 'tt100001', mine: {} }
const V: Viewing = { id: 'v1', title: T.id, at: '2026-03-10', season: 1, episode: 1, by: 'trakt' }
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
    const got = await askAll(toAsk(lib, today), today, async () => META)
    const next = learn(lib, got, today)
    expect(next.titles[0]).toMatchObject({ minutes: 50, poster: META.poster, details: { seasons: [2] }, unsent: { facts: true } })
    expect(next.viewings[0]).toMatchObject({ name: 'Low Tide', released: '2026-03-02' })
  })
  it('is asked for once, and again only of a series that goes on', () => {
    const with_ = (details: Title['details'], t: Partial<Title> = {}) => toAsk({ titles: [{ ...T, ...t, details }], viewings: [V] }, '2027-04-01').length
    expect([with_(undefined), with_({ on: '2027-03-31', running: true }), with_({ on: '2027-03-20', running: true }), with_({ on: '2027-03-20' }), with_(undefined, { imdb: undefined })]).toEqual([1, 0, 1, 0, 0])
  })
  it('asks every series once more for its running time, which used to be one episode’s', () => {
    const at = (on: string, day: string) => toAsk({ titles: [{ ...T, details: { on } }], viewings: [V] }, day).length
    expect([at('2027-01-01', '2027-01-02'), at('2027-01-02', '2027-01-02'), at('2027-01-02', '2027-01-03'), at('2027-01-03', '2027-01-03')]).toEqual([0, 0, 1, 0])
  })
  it('does without one that can’t be had', async () => {
    const got = await askAll([T], today, async () => { throw new Error('away') })
    expect(learn(lib, got, today).titles[0].details?.genres).toBeUndefined()
  })
})
