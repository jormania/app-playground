import { expect, it } from 'vitest'
import type { OnStremio, Title, Viewing } from '../domain'
import { shelves } from './shelf'
import { itemOf } from './view'

const on = (over: Partial<OnStremio> = {}): OnStremio => ({ on: '2026-06-01', library: true, last: '2026-05-10T19:00:00.000Z', percent: 40, ...over })
const film = (stremio: OnStremio, mine: Title['mine'] = {}, at?: string) => itemOf({ id: 'f', kind: 'film', title: 'A Cold Coast', mine, stremio }, at ? [{ id: 'v', title: 'f', at, by: 'trakt' }] : [], '2026-06-01')
const series = (stremio: OnStremio, eps: number, at = '2026-05-10', mine: Title['mine'] = {}) => itemOf({ id: 's', kind: 'series', title: 'The Harbour', aired: 8, mine, stremio }, Array.from({ length: eps }, (_, n): Viewing => ({ id: `v${n}`, title: 's', at, season: 1, episode: n + 1, by: 'trakt' })), '2026-06-01')
const where = (i: ReturnType<typeof film>) => { const s = shelves([i]); return (['half', 'waits', 'unsaid', 'rest'] as const).filter((k) => s[k].length).join() }

it('has what you stopped part way, and not what you dropped', () => {
  expect(where(film(on()))).toBe('half')
  expect(where(film(on(), { says: 'dropped' }))).toBe('rest')
  expect(where(film(on({ library: false }), { says: 'dropped' }))).toBe('')
  expect(where(series(on({ at: '1x3', ticked: 2, ticks: '1x1-2 at 2' }), 0, undefined, { says: 'dropped' }))).toBe('rest')
})
it('nor what you finished since, until you begin it again', () => {
  expect(where(film(on(), {}, '2026-05-10'))).toBe('rest')
  expect(where(film(on(), {}, '2026-02-01'))).toBe('half')
  expect(where(series(on({ at: '1x3' }), 2))).toBe('half')
  expect(where(series(on({ at: '1x3' }), 3))).toBe('rest')
})
it('takes what you only looked at for not begun', () => { expect(where(film(on({ percent: 5 })))).toBe('waits') })
