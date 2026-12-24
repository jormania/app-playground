import { describe, expect, it } from 'vitest'
import { APPS } from '../apps-registry.js'
import { layoutCone, placeApps, renderCone, ringCounts } from './cone.js'
import { renderFlake } from '../shared/appFlake.js'

const sum = (list) => list.reduce((a, b) => a + b, 0)
const points = (s) => s.split(' ').map((p) => p.split(',').map(Number))

describe('ringCounts', () => {
  it('seats every app, and never narrows on the way out', () => {
    for (let n = 1; n <= 80; n++) {
      const counts = ringCounts(n)
      expect(sum(counts)).toBe(n)
      expect(Math.min(...counts)).toBeGreaterThan(0)
      expect([...counts].sort((a, b) => a - b)).toEqual(counts)
    }
    expect(ringCounts(0)).toEqual([])
  })
})

describe('layoutCone', () => {
  it('stays inside its 1000-unit box at any size', () => {
    for (const n of [1, 5, APPS.length, 40, 60]) {
      for (const cell of layoutCone(n)) {
        for (const v of points(cell.outline).flat()) {
          expect(v).toBeGreaterThanOrEqual(-1)
          expect(v).toBeLessThanOrEqual(1080)
        }
      }
    }
    expect(layoutCone(0)).toEqual([])
  })
  it('is drawn the same way every time', () => {
    expect(layoutCone(25)).toEqual(layoutCone(25))
  })
  it('keeps facets big enough to tap on a 360px phone', () => {
    // The stage is about 340px wide there: 1000 units to 340px. WCAG 2.5.8 asks 24px.
    for (const cell of layoutCone(APPS.length)) expect(cell.size * 0.34).toBeGreaterThanOrEqual(24)
  })
})

describe('renderCone', () => {
  it('gives every app one facet of its own, linked and named', () => {
    const cells = placeApps(APPS).map((p) => p.cell)
    expect(new Set(cells).size).toBe(APPS.length)
    const html = renderCone(APPS)
    expect(html.match(/<a class="facet ice"/g)).toHaveLength(APPS.length)
    for (const app of APPS) expect(html).toContain(`href="/${app.file}"`)
  })
  it('escapes registry text', () => {
    const html = renderCone([{ file: 'x.html', title: '"><script>', iconBg: '#336699' }])
    expect(html).not.toContain('<script')
  })
})

describe('renderFlake', () => {
  it('has six arms and unique ids, with or without a drawn mark', () => {
    const drawn = renderFlake(APPS[0], 'f1')
    expect(drawn.match(/href="#f1-arm"/g)).toHaveLength(6)
    expect(drawn).toContain('id="f1-m"')
    const bare = renderFlake({ file: 'none.html', title: 'The <b>' }, 'f2')
    expect(bare).not.toContain('f2-m')
    expect(bare).toContain('&lt;')
  })
})
