// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import {
  loadRoutines,
  persistRoutines,
  encodeRoutines,
  decodeRoutines,
  mergeImported,
  playableSteps,
  routinesLink,
} from './routines'

const routine = {
  id: 'r1',
  name: 'Morgen-Dehnung ✓',
  repeat: 3,
  steps: [
    { id: 'a', label: 'Cat-cow', seconds: 60, kind: 'active' },
    { id: 'b', label: '', seconds: 1500, kind: 'rest', unit: 'min' },
  ],
}

describe('routines storage', () => {
  beforeEach(() => localStorage.clear())

  it('turns the single Custom sequence saved by earlier builds into "My routine"', () => {
    localStorage.setItem('tempo:config:custom', JSON.stringify([{ id: 'x', label: 'Old', seconds: 30, kind: 'rest' }]))
    const [r] = loadRoutines()
    expect(r.name).toBe('My routine')
    expect(r.steps[0]).toMatchObject({ label: 'Old', seconds: 30 })
    expect(r.repeat).toBe(1)
  })

  it('starts empty with nothing saved', () => {
    expect(loadRoutines()).toEqual([])
  })

  it('round-trips, and mirrors the open routine into config:custom', () => {
    persistRoutines([routine], 'r1')
    expect(loadRoutines()).toEqual([routine])
    expect(JSON.parse(localStorage.getItem('tempo:config:custom'))).toEqual(routine.steps)
  })
})

describe('share links', () => {
  it('encode → decode keeps names (unicode too), steps, units and repeat', () => {
    const [back] = decodeRoutines(encodeRoutines([routine]))
    expect(back.name).toBe(routine.name)
    expect(back.repeat).toBe(3)
    expect(back.steps.map(({ id: _id, ...s }) => s)).toEqual(routine.steps.map(({ id: _id, ...s }) => s))
    expect(back.id).not.toBe('r1')
  })

  it('rejects garbage', () => {
    expect(decodeRoutines('not-a-code')).toBeNull()
    expect(decodeRoutines(btoa('{"v":2}'))).toBeNull()
  })

  it('builds a link under the Tempo page', () => {
    expect(routinesLink([routine], 'https://x.test')).toMatch(/^https:\/\/x\.test\/tempo-react\.html#import=[\w-]+$/)
  })

  it('imports beside existing routines without name clashes', () => {
    const merged = mergeImported([routine], [routine, routine])
    expect(merged.map((r) => r.name)).toEqual([routine.name, `${routine.name} (2)`, `${routine.name} (3)`])
  })

  it('names unnamed steps for playing', () => {
    expect(playableSteps(routine).map((s) => s.label)).toEqual(['Cat-cow', 'Step 2'])
  })
})
