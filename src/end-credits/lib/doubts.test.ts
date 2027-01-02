import { describe, expect, it } from 'vitest'
import type { Title, Viewing } from '../domain'
import { doubtsOf } from './doubts'
import { beganOn, settle } from './infer'
import { itemsOf } from './view'

const T = (over: Partial<Title> = {}): Title => ({ id: 's', kind: 'series', title: 'The Harbour', aired: 18, details: { on: '2026-03-01', seasons: [10, 8] }, mine: {}, ...over })
const V = (ep: string, at: string, over: Partial<Viewing> = {}): Viewing => { const [season, episode] = ep.split('x').map(Number); return { id: `${over.title ?? ''}${ep}`, title: 's', at, season, episode, by: 'trakt', ...over } }
/** Something else, which the diary began with. */
const old: [Title, Viewing] = [T({ id: 'o', title: 'Older' }), V('1x1', '2025-10-01', { title: 'o' })]
const ask = (t: Partial<Title>, vs: Viewing[], today = '2026-06-01') => { const l = settle({ titles: [T(t), { ...old[0], mine: { says: 'dropped' } }], viewings: [old[1], ...vs] }); return doubtsOf(itemsOf(l, today), beganOn(l.viewings), today).map((d) => `${d.why} ${d.keys.join(' ')} ${d.day}`) }

describe('what the app asks', () => {
  it('whether you saw the start of a series the diary joins midway, unless that was right when it began', () => {
    expect(ask({}, [V('1x3', '2026-05-20')])).toEqual(['first 1x1 1x2 2026-05-20'])
    expect(ask({}, [V('1x3', '2025-10-05')])).toEqual([])
    expect(ask({ mine: { marks: { '1x1': 'seen', '1x2': 'skipped' } } }, [V('1x3', '2026-05-20')])).toEqual([])
  })
  it('whether you saw the last one or two of a season you went quiet on', () => {
    const upTo = (n: number) => Array.from({ length: n }, (_, k) => V(`1x${k + 1}`, '2026-02-01'))
    expect(ask({}, upTo(8))).toEqual(['end 1x9 1x10 2026-02-01'])
    expect(ask({}, upTo(7))).toEqual([])
    expect(ask({}, upTo(10))).toEqual([])
    expect(ask({}, upTo(8), '2026-02-10')).toEqual([])
    expect(ask({ mine: { says: 'dropped' } }, upTo(8))).toEqual([])
  })
  it('whether you finished what was paused well into it', () => {
    const film = (percent: number, at: string) => ask({ kind: 'film', aired: undefined, details: undefined, left: { percent, at } }, [])
    expect(film(66, '2026-05-01T20:00:00.000Z')).toEqual(['paused  2026-05-01'])
    expect(film(40, '2026-05-01T20:00:00.000Z')).toEqual([])
    expect(film(66, '2026-05-30T20:00:00.000Z')).toEqual([])
  })
  it('of a season left for a later one only how that one ended', () => { expect(ask({ details: { on: '2026-03-01', seasons: [2, 3, 5] } }, [V('1x1', '2026-05-01'), V('3x1', '2026-05-20')])).toEqual(['jump 1x2 2026-05-20']) })
})
