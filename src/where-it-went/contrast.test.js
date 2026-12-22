import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tripDates } from './lib/period'

// Solarized's own tones read at 3–4:1 on its cream; the app takes the same hues deeper.
const root = process.cwd()
const pick = (css) => Object.fromEntries([...css.matchAll(/--(color-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
const ds = readFileSync(join(root, 'src/ds/tokens.css'), 'utf8')
const own = readFileSync(join(root, 'src/where-it-went/index.css'), 'utf8')
const block = own.slice(own.indexOf(':root:not([data-theme="dark"])'))
const light = { ...pick(ds.slice(0, ds.indexOf('data-theme'))), ...pick(block.slice(0, block.indexOf('}'))) }
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('WhereItWent, light', () => {
  it('has text that reads at 4.5:1 on every surface', () => {
    const low = ['ink', 'muted', 'faint', 'accent', 'success', 'warning', 'danger'].flatMap((c) => ['bg', 'surface', 'surface-2'].map((on) => [c, on]))
      .filter(([c, on]) => ratio(light[`color-${c}`], light[`color-${on}`]) < 4.5)
    expect(low).toEqual([])
  })
})

describe('a trip’s dates', () => {
  it('are written as people write them', () => {
    expect(tripDates('2025-05-10', '2025-05-15')).toBe('10 – 15 May 2025')
    expect(tripDates('2026-06-28', '2026-07-03')).toMatch(/^28 June? – 3 July? 2026$/)
    expect(tripDates('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(tripDates('2026-12-28')).toBe('28 Dec 2026')
  })
})
