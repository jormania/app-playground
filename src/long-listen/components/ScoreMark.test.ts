import { describe, expect, it } from 'vitest'
import { paceOf, scoreLayout } from './ScoreMark'
import { workProgress } from '../screens/ListenMode'

describe('the stage look’s drawing of a work', () => {
  it('reads a movement’s pace from its title', () => {
    expect(paceOf('Adagio molto')).toBe('slow')
    expect(paceOf('Allegro vivace')).toBe('fast')
    expect(paceOf('Finale')).toBe('build')
    expect(paceOf('Andante')).toBe('mid')
  })

  it('gives each movement room in proportion to its length, the same every time', () => {
    const a = scoreLayout('w1', [{ title: 'I', ms: 600000 }, { title: 'II', ms: 200000 }])
    const b = scoreLayout('w1', [{ title: 'I', ms: 600000 }, { title: 'II', ms: 200000 }])
    expect(a).toEqual(b)
    const firstWidth = a.starts[1] - a.starts[0]
    expect(firstWidth).toBeGreaterThan((320 - firstWidth) * 2)
    expect(a.bars.every((x) => x.h > 0 && x.h <= 1 && x.at >= 0 && x.at <= 1)).toBe(true)
  })

  it('shares the room equally while any length is unknown', () => {
    const l = scoreLayout('w2', [{ ms: 600000 }, { ms: null }, { ms: 100000 }])
    expect(Math.round(l.starts[1] - l.starts[0])).toBe(Math.round(l.starts[2] - l.starts[1]))
  })

  it('places the music across the whole work, or says nothing without the lengths', () => {
    expect(workProgress([100, 300], { index: 1, progressMs: 100 })).toBeCloseTo(0.5)
    expect(workProgress(undefined, { index: 0, progressMs: 5 })).toBeNull()
    expect(workProgress([100], null)).toBeNull()
  })
})
