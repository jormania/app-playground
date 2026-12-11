import { describe, expect, it } from 'vitest'
import { clockWords, intervalBefore, parseClock, sittingLengthWords, sittingMaxWorks, sittingMinutes, startTimes } from './sittings'

const min = (m: number) => m * 60000

describe('a sitting’s length', () => {
  it('reads an older sitting by its hours, a newer by its minutes', () => {
    expect(sittingMinutes({ hours: 1 })).toBe(60)
    expect(sittingMinutes({ hours: 2 })).toBe(120)
    expect(sittingMinutes({ hours: 2, minutes: 45 })).toBe(45)
    expect(sittingLengthWords({ hours: 1, minutes: 45 })).toBe('about 45 minutes')
    expect(sittingLengthWords({ hours: 2, minutes: 120 })).toBe('about two hours')
  })
  it('holds fewer works the shorter it is', () => {
    expect([45, 60, 120].map((m) => sittingMaxWorks(m as 45))).toEqual([3, 4, 6])
  })
})

describe('the evening’s clock', () => {
  it('reads a clock time, and nothing else', () => {
    expect(parseClock('20:00')).toBe(1200)
    expect(parseClock('8.05')).toBe(485)
    expect(parseClock('')).toBeNull()
    expect(parseClock('25:00')).toBeNull()
    expect(clockWords(1200 + 25)).toBe('20:25')
    expect(clockWords(1440 + 15)).toBe('00:15')
  })
  it('gives each work its start, with the interval before the last part', () => {
    const at = intervalBefore('concert', [2, 1])
    expect(at).toBe(2)
    const c = startTimes(1200, [min(10), min(35), min(40)], at)
    expect(c.starts).toEqual([1200, 1210, 1265])
    expect(c.interval).toBe(1245)
    expect(c.ends).toBe(1305)
  })
  it('has no interval outside a concert, or with one part', () => {
    expect(intervalBefore('free', [2, 1])).toBe(-1)
    expect(intervalBefore('concert', [3])).toBe(-1)
    expect(intervalBefore(undefined, [1, 1])).toBe(-1)
  })
  it('stops giving times after a length it doesn’t know', () => {
    expect(startTimes(1200, [min(10), undefined, min(20)]).starts).toEqual([1200, 1210, null])
  })
})

describe('an evening timed as it runs', () => {
  it('times the work sounding now, and everything after it, from where the music is', () => {
    // Planned at 20:00 with 20 and 30 minutes; the first actually began at 20:07.
    const { starts, ends } = startTimes(1200, [min(20), min(30), min(10)], -1, { index: 0, at: 1207 })
    expect(starts).toEqual([1207, 1227, 1257])
    expect(ends).toBe(1267)
  })
  it('keeps an interval still to come, and drops one already passed', () => {
    expect(startTimes(1200, [min(20), min(30)], 1, { index: 0, at: 1205 }).starts).toEqual([1205, 1245])
    expect(startTimes(1200, [min(20), min(30)], 1, { index: 1, at: 1250 }).starts).toEqual([1200, 1250])
  })
})
