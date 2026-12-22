import { describe, expect, it } from 'vitest'
import { breathPath, breaths } from './breathLine'
import { EXHALE_END, EXHALE_START } from './breath'

describe('the breath drawn as a line', () => {
  it('is made of the phases the orb plays, the exhale from its shortest to its longest', () => {
    const out = breaths('exhale').filter((p) => p.phase === 'exhale').map((p) => p.dur)
    expect(out[0]).toBe(EXHALE_START)
    expect(out.at(-1)).toBe(EXHALE_END)
    expect(breaths('478').map((p) => p.dur).slice(0, 3)).toEqual([4, 7, 8])
  })
  it('is one unbroken line with a flat top only where the breath is held', () => {
    expect(breathPath('478')).toMatch(/^M[\d.]+ [\d.]+C.*L/)
    expect(breathPath('exhale')).not.toContain('L')
    expect(breathPath('exhale') + breathPath('478')).not.toMatch(/NaN|undefined/)
  })
})
