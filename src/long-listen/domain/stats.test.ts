import { describe, expect, it } from 'vitest'
import { statsSeed } from '../dev/statsSeed'
import { stillWaiting } from './leftovers'
import { hoursWords, stats, type Period, type StatsInput } from './stats'
import { eraOf, formFamily, yearOf } from './workKinds'

const MIN = 60_000
const at = (input: StatsInput, period: Period = 'all', room: 'journal' | 'side' = 'journal') =>
  stats(input, { period, room, timeZone: 'Europe/Bucharest', today: '2026-12-24', week: '2026-W52', phrases: ['the brass', 'the colour', 'the strings', 'the stillness'] })
const total = (xs: { weeks: number; evenings: number }[]) => xs.reduce((n, x) => n + x.weeks + x.evenings, 0)

describe('the words of the stats page', () => {
  it('says hours as a person would', () => {
    expect([12, 60, 118, 203, 599, 1860].map((m) => hoursWords(m * MIN).replace(/\u00a0/g, ' '))).toEqual(['12 min', '1 h', '2 h', '3 h 25 min', '10 h', '31 h'])
  })
  it('reads a year, an era and a form out of the curator’s own words', () => {
    expect([yearOf('1903–05'), yearOf('c. 1720'), yearOf('early 18th century'), yearOf(undefined)]).toEqual([1903, 1720, 1750, undefined])
    expect([eraOf(1720, 'journal'), eraOf(1905, 'journal'), eraOf(2015, 'side')]).toEqual(['Before 1750', '1890–1944', '2010s'])
    expect(['symphonic sketches', 'concerto for orchestra', 'violin concerto', 'symphony', undefined].map(formFamily)).toEqual(['Tone poems', 'Orchestral pieces', 'Concertos', 'Symphonies', undefined])
  })
})

describe('the stats of a room', () => {
  it('is empty before anything is heard', () => {
    const none = Object.fromEntries(Object.keys(statsSeed()).map((k) => [k, []])) as unknown as StatsInput
    const x = at(none)
    expect(x.begun).toBe(false)
    expect(x.standsOut).toEqual([])
    expect(x.backlog.waiting).toEqual([])
  })
  it('adds up the same however the time is cut', () => {
    const x = at(statsSeed())
    expect(x.time.ms).toBeGreaterThan(0)
    expect(total(x.time.byWeek)).toBe(x.time.ms)
    expect(total(x.time.byMonth)).toBe(x.time.ms)
    expect(x.time.weekdays.reduce((n, d) => n + d.ms, 0)).toBe(x.time.ms)
    expect(x.each.reduce((n, p) => n + p.ms, 0)).toBe(x.time.ms)
    expect(x.weekSide.ms + x.eveningSide.ms).toBe(x.time.ms)
  })
  it('narrows to a period', () => {
    const [four, all] = [at(statsSeed(), 'four'), at(statsSeed())]
    expect(four.time.ms).toBeLessThan(all.time.ms)
    expect(four.time.byWeek).toHaveLength(4)
    // What waits, and what to go back to, is the same whatever the period.
    expect(four.backlog.waiting).toEqual(all.backlog.waiting)
    expect(four.again).toEqual(all.again)
  })
  it('keeps what was new and landed, and not what was known or met in a hall first', () => {
    const x = at(statsSeed())
    expect(x.keepers[0].reaction).toBe('loved')
    expect(x.keepers.map((w) => w.workId)).not.toContain('w-11') // liked, and known already
    expect(x.keepers.map((w) => w.workId)).not.toContain('w-9') // not for me
  })
  it('counts the weeks’ programmes and the evenings asked for', () => {
    const x = at(statsSeed())
    expect(x.each.filter((p) => p.kind === 'week')).toHaveLength(8)
    expect(x.each.filter((p) => p.kind === 'evening')).toHaveLength(2)
  })
  it('tells the works known already from the new', () => {
    const { familiar } = at(statsSeed())
    expect(familiar.presented).toBe(30)
    expect(familiar.known.map((w) => w.workId)).toEqual(['w-10', 'w-11'])
    expect(familiar.heardKnown.works).toBe(1)
  })
  it('counts the listener’s own words, once a note', () => {
    const { noticing } = at(statsSeed())
    expect(noticing.map((x) => x.word).sort()).toEqual(['the brass', 'the colour', 'the strings'])
    expect(noticing.every((x) => x.count === 2)).toBe(true)
  })
  it('reads concerts against what was heard at home', () => {
    const { concerts: c } = at(statsSeed())
    expect(c.count).toBe(2)
    expect(c.performers).toEqual([{ name: 'Cristian Mandeal', count: 2 }])
    expect(c.onlyLive.map((w) => w.title).sort()).toEqual(['Piano Concerto', 'Symphonic Dances'])
    expect(c.unsaid.map((x) => x.id)).toEqual(['c-2'])
  })
  it('counts a composer once whoever arranged the work (26 December 2026)', () => {
    const seed = statsSeed()
    const [first] = seed.concerts
    const more = { ...first, id: 'c-9', works: [{ workId: 'w-x1', composer: 'Modest Mussorgsky / Maurice Ravel', title: 'Pictures' }, { workId: 'w-x2', composer: 'Modest Mussorgsky / Dmitri Shostakovich', title: 'Khovanshchina Prelude' }] }
    const { concerts: c } = at({ ...seed, concerts: [...seed.concerts, more] })
    expect(c.composers.filter((x) => /Mussorgsky/.test(x.name))).toHaveLength(1)
  })
})

describe('what was passed over', () => {
  it('lists each skip with its day and programme, newest first, and sets a known one apart', () => {
    const { passed } = at(statsSeed())
    expect(passed.skips.map((k) => k.workId)).toEqual(['w-19', 'w-15', 'w-14', 'w-10', 'w-7'])
    expect(passed.skips.find((k) => k.workId === 'w-10')!.known).toBe(true)
    expect(passed.skips.find((k) => k.workId === 'w-7')).toMatchObject({ begun: true, programmeId: 'prog-2', day: '2026-11-04' })
    expect(passed.disliked.map((w) => w.workId)).toEqual(['w-16', 'w-9'])
    expect(passed.patterns[0]).toBe('You began 2 of the 4 before skipping; the other 2 went unheard.')
  })
  it('says a skip by what was said of the work, without calling it heard', () => {
    const input = statsSeed()
    input.feedback.push({ id: 'why', at: '2026-12-20T10:00:00Z', target: { type: 'work', id: 'w-14' }, programmeId: 'prog-4', reaction: 'not-for-me', note: 'Eighty minutes.' })
    const x = at(input)
    expect(x.passed.skips.find((k) => k.workId === 'w-14')).toMatchObject({ reaction: 'not-for-me', note: 'Eighty minutes.' })
    expect(x.time.ms).toBe(at(statsSeed()).time.ms)
  })
  it('leaves a skip out once the work is heard after all', () => {
    const input = statsSeed()
    input.events.push({ id: 'late', at: '2026-12-22T18:00:00Z', kind: 'heard', recordingId: 'r-14', workId: 'w-14', source: 'manual' })
    expect(at(input).passed.skips.map((k) => k.workId)).not.toContain('w-14')
  })
  it('does not call a work both loved and passed over', () => {
    const input = statsSeed()
    input.events.push({ id: 'again', at: '2026-12-22T18:00:00Z', kind: 'skipped', recordingId: 'r-0', workId: 'w-0', programmeId: 'prog-0', source: 'manual' })
    const x = at(input)
    expect(x.passed.skips.map((k) => k.workId)).not.toContain('w-0')
    expect(x.keepers.map((w) => w.workId)).toContain('w-0')
  })
  it('names an eight-hour album and counts it in nothing', () => {
    const x = at(statsSeed('side'), 'all', 'side')
    const sleep = x.passed.skips.find((k) => k.title === 'Sleep')
    expect(sleep?.marathon).toBe(true)
    expect(x.familiar.presented).toBe(11)
    expect(x.each.find((p) => p.programme.id === sleep!.programmeId)!.offered).toBe(2)
    expect(x.passed.programmes.map((p) => p.programme.id)).not.toContain(sleep!.programmeId)
    expect(x.backlog.waiting.map((w) => w.title)).not.toContain('Sleep')
  })
})

describe('the backlog', () => {
  it('is what This week and the Library count, this week’s left out', () => {
    const input = statsSeed()
    const { waiting, over } = at(input).backlog
    const recs = new Map(input.recordings.map((r) => [r.id, r]))
    expect(waiting.map((w) => w.workId)).toEqual(stillWaiting(input.programmes, input.events, [], new Set(), '2026-W52', recs).map((w) => w.workId))
    expect(waiting.map((w) => w.workId)).toEqual(['w-20'])
    expect(over[over.length - 1]).toMatchObject({ now: true, count: waiting.length })
  })
  it('follows a work left and gone back to', () => {
    // La mer's week left the Boulanger; it was heard seven weeks on.
    const { over, left } = at(statsSeed()).backlog
    expect(left).toMatchObject({ works: 2, returned: 1, skipped: 0 })
    // Two waited at one time or another, and one still does.
    expect(over[0].count).toBe(1)
    expect(Math.max(...over.map((o) => o.count))).toBeLessThanOrEqual(2)
  })
  it('says how it moved in the last four weeks', () => {
    const { lately, over } = at(statsSeed()).backlog
    expect(lately).toBeDefined()
    const then = over[over.length - 5].count
    expect(then + lately!.joined - lately!.left).toBe(over[over.length - 1].count)
  })
})
