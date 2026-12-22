import { describe, it, expect } from 'vitest'
import { MODES } from './modes'
import { LINE, rhythmKnots, rhythmPath, rhythmPoint } from './rhythm'

const rounds = [
  { kind: 'active', seconds: 20 },
  { kind: 'rest', seconds: 10 },
  { kind: 'active', seconds: 20 },
]
const levelAt = (knots, f) => 1 - (rhythmPoint(knots, f).top / 100 * LINE.height - LINE.pad) / (LINE.height - 2 * LINE.pad)

describe('the rhythm line', () => {
  it('is up while you move and down while you rest, in proportion to time', () => {
    const knots = rhythmKnots(rounds)
    expect(levelAt(knots, 0.2)).toBeCloseTo(1, 2)
    expect(levelAt(knots, 0.5)).toBeCloseTo(0, 2)
    expect(levelAt(knots, 0.8)).toBeCloseTo(1, 2)
  })

  it('rises with an inhale, holds, and falls with an exhale', () => {
    const knots = rhythmKnots(MODES.breath478.build({ cycles: 1, pace: 1 }))
    expect(levelAt(knots, 0)).toBeCloseTo(0, 2)
    expect(levelAt(knots, 2 / 19)).toBeCloseTo(0.5, 1)
    expect(levelAt(knots, 8 / 19)).toBeCloseTo(1, 2)
    expect(levelAt(knots, 1)).toBeCloseTo(0, 2)
  })

  it('runs forward, from end to end and inside its box, for every practice', () => {
    for (const mode of Object.values(MODES).filter((m) => m.build)) {
      const knots = rhythmKnots(mode.build(mode.defaults))
      expect(knots[0][0]).toBe(0)
      expect(knots.at(-1)[0]).toBeCloseTo(1, 6)
      knots.forEach(([f], i) => i && expect(f).toBeGreaterThanOrEqual(knots[i - 1][0]))
      for (let f = 0; f <= 1; f += 0.05) {
        const { left, top } = rhythmPoint(knots, f)
        expect(left).toBeGreaterThan(0)
        expect(left).toBeLessThan(100)
        expect(top).toBeGreaterThan(0)
        expect(top).toBeLessThan(100)
      }
    }
  })

  it('draws nothing for a session with no steps', () => {
    expect(rhythmPath(rhythmKnots([]))).toBe('')
  })
})
