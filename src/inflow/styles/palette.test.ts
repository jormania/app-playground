import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(process.cwd(), 'src/inflow/styles', f), 'utf8')
type Tokens = Record<string, string>
const tokens = (block: string): Tokens => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
const [lightCss, darkCss] = read('palette.css').split(':root[data-theme="dark"]')
const light = tokens(lightCss)
const dark = { ...light, ...tokens(darkCss) }
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const hue = (hex: string) => {
  const [r, g, b] = rgb(hex)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  if (max === min) return null
  const h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4
  return (h * 60 + 360) % 360
}

describe('InFlow’s palette', () => {
  it.each([['light', light], ['dark', dark]])('has the contrast it promises, %s', (_, t) => {
    const on = (names: string[]) => names.flatMap((c) => ['color-bg', 'color-surface'].map((p) => [c, p]))
    const under = (min: number, pairs: string[][]) => pairs.filter(([a, b]) => ratio(t[a], t[b]) < min)
    // Text: WCAG 1.4.3. Lines, bars and the edges of controls: 1.4.11.
    expect(under(4.5, [...on(['color-ink', 'color-muted', 'color-faint', 'color-accent', 'color-warning', 'color-danger', 'inflow-up', 'inflow-down']), ['color-on-accent', 'color-accent'], ['color-on-accent', 'chart-1']])).toEqual([])
    expect(under(3, on(['chart-1', 'chart-2', 'chart-3', 'color-border-2', 'part-1', 'part-2', 'part-3']))).toEqual([])
    // Neighbouring slices tell apart by depth, and so do this period and the one before.
    const parts = ['part-1', 'part-2', 'part-3', 'part-4', 'part-5', 'part-other']
    for (let i = 1; i < parts.length; i++) expect(ratio(t[parts[i - 1]], t[parts[i]]), parts[i]).toBeGreaterThan(1.15)
    expect(ratio(t['color-accent'], t['chart-ghost'])).toBeGreaterThan(2.5)
  })

  it('is one family, green to slate-teal; clay means money out or a look needed, red an error', () => {
    const stray = [...Object.entries(light), ...Object.entries(dark)].filter(([name, hex]) => {
      const h = hue(hex)
      if (h === null || /danger/.test(name)) return false
      return /warning|chart-3|inflow-down/.test(name) ? h < 20 || h > 40 : h < 140 || h > 200
    })
    expect(stray).toEqual([])
  })

  it('has no gradients: flat colour behind anything you read', () => {
    expect(read('ui.module.css') + read('palette.css')).not.toMatch(/gradient\(/)
  })
})
