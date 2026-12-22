import { describe, it, expect } from 'vitest'
import { MODES } from './modes'
import { LINE, PAGE, progressParts, rhythmKnots, rhythmPage, rhythmPath, rhythmPoint } from './rhythm'

const rounds = [
  { kind: 'active', seconds: 20 },
  { kind: 'rest', seconds: 10 },
  { kind: 'active', seconds: 20 },
]

describe('the rhythm line', () => {
  it('is up while you move and down while you rest, in proportion to time', () => {
    const knots = rhythmKnots(rounds)
    expect(knots.map(([, level]) => level)).toEqual([1, 1, 0, 0, 1, 1])
    // The first Move ends, and the rest begins, around 20 of 50 seconds.
    expect(knots[1][0]).toBeCloseTo(0.4, 1)
    expect(knots[2][0]).toBeCloseTo(0.4, 1)
  })

  it('rises with an inhale, holds, and falls with an exhale', () => {
    const levels = rhythmKnots(MODES.breath478.build({ cycles: 1, pace: 1 })).map(([, level]) => level)
    expect(levels).toEqual([0, 1, 1, 1, 1, 0])
  })

  it('runs forward from end to end for every practice', () => {
    for (const mode of Object.values(MODES).filter((m) => m.build)) {
      const knots = rhythmKnots(mode.build(mode.defaults))
      expect(knots[0][0]).toBe(0)
      expect(knots.at(-1)[0]).toBeCloseTo(1, 6)
      knots.forEach(([f], i) => i && expect(f).toBeGreaterThanOrEqual(knots[i - 1][0]))
    }
  })

  it('knows where it is at any moment, inside its box', () => {
    const knots = rhythmKnots(rounds)
    const high = (LINE.pad / LINE.height) * 100
    expect(rhythmPoint(knots, 0.2).top).toBeCloseTo(high)
    expect(rhythmPoint(knots, 0.5).top).toBeCloseTo(100 - high)
    let was = -1
    for (let f = 0; f <= 1.0001; f += 0.05) {
      const { left, top } = rhythmPoint(knots, f)
      expect(left).toBeGreaterThan(was)
      expect(top).toBeGreaterThan(0)
      expect(top).toBeLessThan(100)
      was = left
    }
  })

  it('draws nothing for a session with no steps', () => {
    expect(rhythmPath(rhythmKnots([]))).toBe('')
  })
})

describe('the stretch shown while a session runs', () => {
  const long = Array.from({ length: 41 }, (_, i) => ({ kind: i % 2 ? 'rest' : 'active', seconds: 10 }))

  it('is the whole session when it fits', () => {
    const page = rhythmPage(rounds, 1, 0.5)
    expect(page.steps).toHaveLength(3)
    expect(page.at).toBeCloseTo(0.5)
    expect(page.more || page.earlier).toBe(false)
  })

  it('always holds the step you are on, moves forward, and ends on a full page', () => {
    long.forEach((_, i) => {
      const { start, steps, at } = rhythmPage(long, i, 0.5)
      expect(steps).toHaveLength(PAGE)
      expect(i).toBeGreaterThanOrEqual(start)
      expect(i).toBeLessThan(start + PAGE)
      expect(at).toBeCloseTo((i - start + 0.5) / PAGE)
    })
    expect(rhythmPage(long, 0, 0)).toMatchObject({ earlier: false, more: true })
    expect(rhythmPage(long, 40, 1)).toMatchObject({ earlier: true, more: false, at: 1 })
  })
})

describe('progress, near and far', () => {
  it('pulls out the figure of the innermost count', () => {
    expect(progressParts('Round 3 of 8')).toEqual({ words: 'Round', figure: '3/8' })
    expect(progressParts('Set 2 of 3 · Round 4 of 8')).toEqual({ words: 'Set 2 of 3 · Round', figure: '4/8' })
    expect(progressParts('Starting')).toEqual({ words: 'Starting', figure: null })
  })
})
