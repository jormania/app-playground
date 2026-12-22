import { describe, it, expect } from 'vitest'
import { normalizePreferences, cuesFor, cuePatch } from './preferences'
import { spokenLength } from './speech'
import { breathScale } from '../components/BreathGuide'
import { formatLength } from './duration'

describe('normalizePreferences', () => {
  it('reads an older save without losing its choices', () => {
    const p = normalizePreferences({ prepare: false, tickWindow: 8, intervalChime: true, chimeInterval: 10 })
    expect(p.countIn).toBe(0)
    expect(cuesFor(p, 'rounds').tick).toBe(8)
    expect(cuesFor(p, 'custom')).toEqual({ tick: 8, chime: 10 })
    expect(cuesFor(p, 'sitwalk').chime).toBe(10)
    // The old keys are still there, as they were.
    expect(p.tickWindow).toBe(8)
    expect(p.prepare).toBe(false)
  })

  it('defaults: 3 s count-in, voice off, 5 s heads-up, no chime', () => {
    const p = normalizePreferences(null)
    expect(p.countIn).toBe(3)
    expect(p.voice).toBe('off')
    expect(cuesFor(p, 'cycles')).toEqual({ tick: 5, chime: 0 })
    expect(cuesFor(p, 'box')).toEqual({ tick: 0, chime: 0 })
  })

  it('newer per-practice values win over the old global ones', () => {
    const p = normalizePreferences({ tickWindow: 8, cues: { rounds: { tick: 3 } }, countIn: 10 })
    expect(cuesFor(p, 'rounds').tick).toBe(3)
    expect(cuesFor(p, 'cycles').tick).toBe(8)
    expect(p.countIn).toBe(10)
  })

  it('rejects values outside the offered options', () => {
    const p = normalizePreferences({ countIn: 7, voice: 'shout', cues: { rounds: { tick: 99 } } })
    expect(p.countIn).toBe(3)
    expect(p.voice).toBe('off')
    expect(cuesFor(p, 'rounds').tick).toBe(5)
  })

  it('cuePatch changes one practice only', () => {
    const p = normalizePreferences({})
    const next = normalizePreferences({ ...p, ...cuePatch(p, 'rounds', { tick: 0 }) })
    expect(cuesFor(next, 'rounds').tick).toBe(0)
    expect(cuesFor(next, 'cycles').tick).toBe(5)
  })
})

describe('spokenLength', () => {
  it('says lengths the way a person would', () => {
    expect(spokenLength(1)).toBe('1 second')
    expect(spokenLength(20)).toBe('20 seconds')
    expect(spokenLength(60)).toBe('1 minute')
    expect(spokenLength(150)).toBe('2 minutes 30 seconds')
  })
})

describe('breathScale', () => {
  it('grows on the inhale, shrinks on the exhale, holds still', () => {
    expect(breathScale('inhale', 'prepare', 0)).toBeCloseTo(0.84)
    expect(breathScale('inhale', 'prepare', 1)).toBeCloseTo(1)
    expect(breathScale('exhale', 'hold', 0.5)).toBeCloseTo(0.92)
    expect(breathScale('hold', 'inhale', 0.3)).toBe(1)
    expect(breathScale('hold', 'exhale', 0.3)).toBe(0.84)
  })
})

describe('formatLength', () => {
  it('keeps a paced 4-7-8 count to one decimal', () => {
    expect(formatLength(5.25)).toBe('5.3s')
    expect(formatLength(20)).toBe('20s')
  })
})
