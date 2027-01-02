import { describe, expect, it } from 'vitest'
import type { Library, Title, Viewing } from '../domain'
import { settle } from './infer'

const T = (over: Partial<Title> = {}): Title => ({ id: 's', kind: 'series', title: 'The Harbour', minutes: 50, details: { on: '2026-03-01', seasons: [8, 6, 8] }, mine: {}, ...over })
const V = (ep: string, at: string, over: Partial<Viewing> = {}): Viewing => { const [season, episode] = ep.split('x').map(Number); return { id: `${ep}@${at}`, title: 's', at, season, episode, by: 'trakt', ...over } }
const put = (viewings: Viewing[], t: Partial<Title> = {}): Library => settle({ titles: [T(t)], viewings })
/** What is in the diary, in the order of the episodes, with a star on what the app filled in. */
const said = (l: Library) => l.viewings.filter((v) => !v.gone && !v.out).sort((a, b) => a.season! - b.season! || a.episode! - b.episode!).map((v) => `${v.season}x${v.episode}${v.by === 'app' ? '*' : ''} ${v.at.slice(0, 10)}`)

describe('an episode nobody noted', () => {
  it('has the day of the next one that was watched', () => {
    expect(said(put([V('2x2', '2026-12-30'), V('2x4', '2027-01-01')]))).toEqual(['2x2 2026-12-30', '2x3* 2027-01-01', '2x4 2027-01-01'])
  })
  it('is filled in to the end of a season you left only where Stremio has it ticked', () => {
    const vs = [V('1x7', '2026-03-01'), V('2x2', '2026-03-09')]
    expect(said(put(vs))).toEqual(['1x7 2026-03-01', '2x1* 2026-03-09', '2x2 2026-03-09'])
    const stremio = { on: '2026-03-10', library: true, ticked: 10, ticks: '2x1-2 at 10' }
    expect(said(put(vs, { stremio }))).toEqual(['1x7 2026-03-01', '1x8* 2026-03-09', '2x1* 2026-03-09', '2x2 2026-03-09'])
    expect(said(put(vs, { stremio: { ...stremio, ticked: 9 } }))).toHaveLength(3)
  })
  it('of another season isn’t taken for granted, and of one you began always is', () => {
    const far = [V('1x7', '2026-03-01'), V('3x2', '2026-03-09')]
    expect(said(put(far))).toEqual(['1x7 2026-03-01', '3x1* 2026-03-09', '3x2 2026-03-09'])
    expect(said(put(far, { mine: { marks: { '1x8': 'seen' } } }))).toContain('1x8* 2026-03-09')
    expect(said(put([V('1x1', '2026-03-01T19:00:00.000Z'), V('1x5', '2026-03-01T20:00:00.000Z')]))).toHaveLength(5)
  })
  it('isn’t guessed at before the first or after the last', () => { expect(said(put([V('1x3', '2026-03-01'), V('1x4', '2026-03-02')]))).toHaveLength(2) })
  it('is filled in before the first only where the season began after the diary did', () => {
    const at = (began: string[]) => said(settle({ titles: [T({ details: { on: '2026-03-01', seasons: [8, 6], began } }), T({ id: 'x' })], viewings: [V('1x1', '2026-01-01', { title: 'x' }), V('2x3', '2026-02-20')] })).slice(1)
    expect(at(['2024-01-01', '2026-02-01'])).toEqual(['2x1* 2026-02-20', '2x2* 2026-02-20', '2x3 2026-02-20'])
    expect(at(['2024-01-01', '2025-12-01'])).toEqual(['2x3 2026-02-20'])
  })
  it('goes by the evening: after midnight is still the day before', () => { expect(said(put([V('1x1', '2026-03-01'), V('1x3', '2026-03-03T00:30:00.000Z')]))[1]).toBe('1x2* 2026-03-02') })
  it('moves with the next one, and goes once it was noted after all', () => {
    const l = put([V('1x1', '2026-03-01'), V('1x4', '2026-03-10')])
    const more = settle({ ...l, viewings: [...l.viewings, V('1x3', '2026-03-05')] })
    expect(said(more)).toEqual(['1x1 2026-03-01', '1x2* 2026-03-05', '1x3 2026-03-05', '1x4 2026-03-10'])
  })
  it('stays out once you said that you skipped it or didn’t watch it', () => {
    expect(said(put([V('1x1', '2026-03-01'), V('1x4', '2026-03-10')], { mine: { marks: { '1x2': 'skipped' } } }))).toEqual(['1x1 2026-03-01', '1x3* 2026-03-10', '1x4 2026-03-10'])
    expect(said(put([V('1x1', '2026-03-01'), V('1x2', '2026-03-02', { out: true }), V('1x3', '2026-03-03')]))).toHaveLength(2)
  })
  it('gets a day of its own where you only said that you saw it', () => { expect(said(put([V('1x1', '2026-03-01'), V('1x3', '2026-03-04')], { mine: { marks: { '1x2': 'seen' } } }))).toContain('1x2* 2026-03-04') })
  it('isn’t assumed of something you pick from: a talk show, an anthology watched out of order, one in a hundred', () => {
    expect(said(put([V('1x1', '2026-03-01'), V('1x5', '2026-03-02')], { details: { on: '2026-03-01', genres: ['Talk-Show'] } }))).toHaveLength(2)
    expect(said(put([V('3x1', '2026-03-01'), V('1x2', '2026-03-03'), V('2x4', '2026-03-05'), V('1x6', '2026-03-09')]))).toHaveLength(4)
    expect(said(put([V('1x3', '2026-03-01'), V('1x90', '2026-03-02')]))).toHaveLength(2)
  })
  it('leaves the specials alone', () => { expect(said(put([V('0x1', '2026-03-01'), V('0x9', '2026-03-02')]))).toHaveLength(2) })
})
describe('a log that is wrong', () => {
  it('gives an episode noted before it was broadcast its own number, and says what it was noted as', () => {
    const l = put([V('3x3', '2026-04-15T19:00:00.000Z'), V('3x6', '2026-04-26T19:00:00.000Z', { released: '2026-05-06' }), V('3x5', '2026-05-02T19:00:00.000Z'), V('3x6', '2026-05-09T19:00:00.000Z', { released: '2026-05-06' })])
    expect(said(l)).toEqual(['3x3 2026-04-15', '3x4 2026-04-26', '3x5 2026-05-02', '3x6 2026-05-09'])
    expect(l.viewings.find((v) => v.episode === 4)!.was).toBe('3x6')
  })
  it('joins one episode watched over two evenings, and not one watched again after others', () => {
    expect(said(put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x1', '2026-03-02T20:00:00.000Z')]))).toHaveLength(1)
    expect(said(put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x2', '2026-03-02T20:00:00.000Z'), V('1x1', '2026-03-03T20:00:00.000Z')]))).toHaveLength(3)
    expect(said(put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x1', '2026-06-02T20:00:00.000Z')]))).toHaveLength(2)
  })
  it('keeps only the day of two that can’t both have ended then', () => {
    expect(put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x2', '2026-03-01T20:04:00.000Z'), V('1x3', '2026-03-01T21:00:00.000Z')]).viewings.map((v) => v.at)).toEqual(['2026-03-01', '2026-03-01', '2026-03-01T21:00:00.000Z'])
  })
  it('never touches what you said yourself', () => {
    const own = [V('1x1', '2026-03-01', { by: 'hand' }), V('1x1', '2026-03-02', { by: 'hand' })]
    const lib = { titles: [T()], viewings: own }
    expect(settle(lib)).toBe(lib)
  })
})
it('a second run changes nothing', () => {
  const once = put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x1', '2026-03-02T20:00:00.000Z'), V('1x5', '2026-03-02T20:05:00.000Z'), V('3x3', '2026-03-20')])
  expect(settle(once)).toBe(once)
  const near = put([V('1x1', '2026-03-01T20:00:00.000Z'), V('1x3', '2026-03-01T20:30:00.000Z'), V('1x9', '2026-03-01T20:31:00.000Z')])
  expect(settle(near)).toBe(near)
})
