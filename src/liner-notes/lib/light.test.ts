import { describe, expect, it } from 'vitest'
import { DARKNESS, lightFrom, lightOfInks, notOrange, oklch } from './light'

const px = (...of: [string, number][]) => of.flatMap(([hex, n]) => Array.from({ length: n }, () => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255)).flat())
describe('the light a cover gives', () => {
  it('has the eye’s own hues', () => {
    // CSS Color 4's reference values.
    const near = (hex: string, l: number, c: number, h: number) => { const [a, b, d] = oklch(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number])); expect(a).toBeCloseTo(l, 2); expect(b).toBeCloseTo(c, 2); expect(Math.abs(d - h)).toBeLessThan(1) }
    near('#ff0000', 0.628, 0.258, 29.2); near('#00ff00', 0.866, 0.295, 142.5); near('#0000ff', 0.452, 0.313, 264.1)
  })
  it('is the colour there is most of, with a second far from it', () => {
    const l = lightFrom(px(['#1840c0', 60], ['#30a060', 20], ['#000000', 40]))
    expect(l.h).toBeGreaterThan(250); expect(l.h).toBeLessThan(280)
    expect(l.h2).toBeGreaterThan(140); expect(l.h2).toBeLessThan(165)
    expect(l.c).toBeGreaterThan(0.08)
  })
  it('is no light at all for a grey one, or for nothing', () => {
    expect(lightFrom(px(['#777777', 50], ['#111111', 50]))).toEqual(DARKNESS)
    expect(lightFrom([])).toEqual(DARKNESS)
  })
  it('is never the sticker’s orange, which means something', () => {
    for (let h = 0; h < 360; h++) { const n = notOrange(h); expect(n <= 14 || n >= 72).toBe(true) }
    for (const hex of ['#ff5a1f', '#c98a5a', '#8a4a20', '#e07030']) { const { h, h2 } = lightOfInks(hex, '#000000'); for (const x of [h, h2]) expect(x <= 14 || x >= 72).toBe(true) }
  })
})
