import { expect, it } from 'vitest'
import type { OnStremio, Title, Viewing } from '../domain'
import { partWay, shelves, upNext } from './shelf'
import { itemOf } from './view'

const on = (over: Partial<OnStremio> = {}): OnStremio => ({ on: '2026-06-01', library: true, last: '2026-05-10T19:00:00.000Z', percent: 40, resume: true, ...over })
const film = (stremio: OnStremio, mine: Title['mine'] = {}, at?: string) => itemOf({ id: 'f', kind: 'film', title: 'A Cold Coast', mine, stremio }, at ? [{ id: 'v', title: 'f', at, by: 'trakt' }] : [], '2026-06-01')
const series = (stremio: OnStremio, eps: number, at = '2026-05-10', mine: Title['mine'] = {}) => itemOf({ id: 's', kind: 'series', title: 'The Harbour', aired: 8, mine, stremio }, Array.from({ length: eps }, (_, n): Viewing => ({ id: `v${n}`, title: 's', at, season: 1, episode: n + 1, by: 'trakt' })), '2026-06-01')
const where = (i: ReturnType<typeof film>) => { const s = shelves([i]); return (['going', 'watched', 'unwatched'] as const).filter((k) => s[k].length).join() }

it('goes on with what Stremio does, and not with what you dropped', () => {
  expect(where(film(on()))).toBe('going')
  expect(where(film(on({ percent: 3 })))).toBe('going')
  expect(where(film(on({ resume: undefined })))).toBe('unwatched')
  expect(where(film(on(), { says: 'dropped' }))).toBe('unwatched')
  expect(where(film(on({ library: false }), { says: 'dropped' }))).toBe('')
  expect(where(series(on({ at: '1x3', ticked: 2, ticks: '1x1-2 at 2' }), 0, undefined, { says: 'dropped' }))).toBe('watched')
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
