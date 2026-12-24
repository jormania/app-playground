import { describe, expect, it } from 'vitest'
import { APPS } from '../../apps-registry'
import { iceStyle } from './cut'

describe('iceStyle', () => {
  const all = APPS.map(iceStyle)
  it('is the same for an app every time', () => {
    expect(APPS.map(iceStyle)).toEqual(all)
  })
  it('meets inside the tile, and varies from app to app', () => {
    for (const s of all) {
      expect(parseInt(s['--cut-x'])).toBeGreaterThanOrEqual(30)
      expect(parseInt(s['--cut-x'])).toBeLessThanOrEqual(70)
      expect(parseInt(s['--cut-y'])).toBeGreaterThanOrEqual(26)
      expect(parseInt(s['--cut-y'])).toBeLessThanOrEqual(62)
    }
    expect(new Set(all.map((s) => s['--cut-from'])).size).toBeGreaterThan(APPS.length * 0.7)
  })
  it('leaves --cut to the stylesheet, or a hover could not turn it', () => {
    for (const s of all) expect(s).not.toHaveProperty('--cut')
  })
})
