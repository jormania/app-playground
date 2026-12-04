import { describe, it, expect } from 'vitest'
import { APPS } from '../../apps-registry'
import { appHue, hueStyle } from './appHue'

// Plate colours are derived from the registry's iconBg rather than kept in a
// second palette, so what matters is that every registry value parses, and that
// the derived saturation stays inside the band that keeps plates even in weight.
describe('appHue', () => {
  it('takes the hue of an rgba() iconBg', () => {
    expect(appHue('rgba(255,30,30,0.14)').h).toBe(0)
    expect(appHue('rgba(30,107,87,0.14)').h).toBeGreaterThan(150)
    expect(appHue('rgba(30,107,87,0.14)').h).toBeLessThan(170)
  })

  it('accepts a hex colour too', () => {
    expect(appHue('#2266cc').h).toBeGreaterThan(200)
  })

  it('falls back to the Cabinet gold for a grey or missing colour', () => {
    const gold = appHue(undefined)
    expect(appHue('rgba(120,120,120,0.14)')).toEqual(gold)
    expect(appHue('var(--whatever)')).toEqual(gold)
    expect(gold.h).toBe(38)
  })

  it('clamps neon and washed-out colours into one saturation band', () => {
    const neon = appHue('rgba(0,229,255,0.15)')
    expect(neon.s).toBeLessThanOrEqual(58)
    expect(appHue('rgba(200,190,180,0.1)').s).toBeGreaterThanOrEqual(12)
  })

  it('parses every iconBg in the registry', () => {
    for (const app of APPS.filter((a) => a.kind)) {
      const { h, s } = appHue(app.iconBg)
      expect(Number.isFinite(h), app.title).toBe(true)
      expect(s, app.title).toBeGreaterThanOrEqual(12)
      expect(s, app.title).toBeLessThanOrEqual(58)
    }
  })

  it('exposes the result as custom properties for the plate', () => {
    expect(hueStyle('rgba(255,30,30,0.14)')).toEqual({ '--app-h': 0, '--app-s': expect.any(Number) })
  })
})
