import { describe, it, expect } from 'vitest'
import { MODES, cleanPresetConfig, isDefaultConfig } from './modes'
import { formatDuration, formatClock, formatLength } from './duration'

describe('preset plans (describe)', () => {
  it('Rounds says the rest only falls between rounds', () => {
    expect(MODES.rounds.describe(MODES.rounds.defaults)).toBe('8 rounds of 20s moving, with 10s rest between.')
    expect(MODES.rounds.describe({ work: 90, rest: 30, rounds: 1, warmup: 60 })).toBe(
      'A 1 min warm-up, then one 1 min 30s round of movement.',
    )
  })

  it('Cycles says when the long break happens, and when it cannot', () => {
    expect(MODES.cycles.describe(MODES.cycles.defaults)).toBe(
      '8 focus blocks of 25 min, with 5 min breaks between and a 15 min break after every 4th.',
    )
    expect(MODES.cycles.describe({ ...MODES.cycles.defaults, totalCycles: 4 })).toBe(
      '4 focus blocks of 25 min, with 5 min breaks between. Too few blocks for a long break.',
    )
    expect(MODES.cycles.describe({ ...MODES.cycles.defaults, totalCycles: 1 })).toBe('One 25 min focus block.')
  })

  it('every preset describes its own defaults without throwing', () => {
    for (const mode of Object.values(MODES)) {
      if (mode.isCustom) continue
      expect(mode.describe(mode.defaults)).toMatch(/\.$/)
      expect(mode.summarize(mode.defaults)).toBeTruthy()
    }
  })
})

describe('Custom summary', () => {
  it('skips unnamed steps instead of leaving an empty slot', () => {
    const steps = [
      { label: 'Cat-cow', seconds: 60 },
      { label: '', seconds: 30 },
    ]
    expect(MODES.custom.summarize(steps)).toBe('2 steps · Cat-cow')
  })
})

describe('cleanPresetConfig', () => {
  it('fills fields an older save lacks and clamps the rest', () => {
    const clean = cleanPresetConfig(MODES.rounds, { work: 9999, rest: 'x', rounds: 3 })
    expect(clean).toEqual({ work: 600, rest: 10, rounds: 3, sets: 1, setRest: 60, warmup: 0 })
  })

  it('knows the defaults when it sees them', () => {
    expect(isDefaultConfig(MODES.box, cleanPresetConfig(MODES.box, null))).toBe(true)
    expect(isDefaultConfig(MODES.box, { side: 5, cycles: 8 })).toBe(false)
  })
})

describe('duration formatting', () => {
  it('shows short totals in seconds instead of "0 min"', () => {
    expect(formatDuration(19)).toBe('19 sec')
    expect(formatDuration(245 * 60)).toBe('4h 5min')
  })

  it('formats the clock with hours only when needed', () => {
    expect(formatClock(19)).toBe('0:19')
    expect(formatClock(3900)).toBe('1:05:00')
  })

  it('formats lengths in words', () => {
    expect(formatLength(20)).toBe('20s')
    expect(formatLength(150)).toBe('2 min 30s')
    expect(formatLength(600)).toBe('10 min')
  })
})

describe('new preset options', () => {
  it('4-7-8 pace keeps the ratio and rejects unknown paces', () => {
    const segs = MODES.breath478.build({ cycles: 1, pace: 0.75 })
    expect(segs.map((x) => x.seconds)).toEqual([3, 5.25, 6])
    expect(cleanPresetConfig(MODES.breath478, { cycles: 2, pace: 3 }).pace).toBe(1)
    expect(MODES.breath478.describe({ cycles: 4, pace: 1.25 })).toMatch(/one breath takes 23.8s/)
  })

  it('Rounds sets: a set break between sets, none after the last', () => {
    const segs = MODES.rounds.build({ work: 20, rest: 10, rounds: 2, sets: 2, setRest: 60, warmup: 0 })
    expect(segs.map((x) => `${x.label}:${x.seconds}`)).toEqual([
      'Move:20',
      'Rest:10',
      'Move:20',
      'Set break:60',
      'Move:20',
      'Rest:10',
      'Move:20',
    ])
    expect(segs[4].progress).toBe('Set 2 of 2 · Round 1 of 2')
    expect(MODES.rounds.describe({ work: 20, rest: 10, rounds: 8, sets: 3, setRest: 60, warmup: 0 })).toBe(
      '3 sets of 8 rounds of 20s moving, with 10s rest between; 1 min between sets.',
    )
  })

  it('every builder labels progress in its own words', () => {
    expect(MODES.cycles.build(MODES.cycles.defaults)[2].progress).toBe('Block 2 of 8')
    expect(MODES.sitwalk.build(MODES.sitwalk.defaults)[1].progress).toBe('Walk 1 of 1')
    expect(MODES.box.build(MODES.box.defaults)[4].progress).toBe('Round 2 of 8')
  })
})
