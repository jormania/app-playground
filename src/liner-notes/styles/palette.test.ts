import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(process.cwd(), 'src/liner-notes/styles', f), 'utf8')
type Tokens = Record<string, string>
const tokens = (block: string): Tokens => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
const [lightCss, darkCss] = read('palette.css').split(':root[data-theme="dark"]')
const light = tokens(lightCss)
const dark = { ...light, ...tokens(darkCss) }
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (hex: string) => { const [r, g, b] = rgb(hex).map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

describe('Liner Notes’ palette', () => {
  it.each([['light', light], ['dark', dark]])('has the contrast it promises, %s', (_, t) => {
    const on = (names: string[]) => names.flatMap((c) => ['color-bg', 'color-surface'].map((p) => [c, p]))
    const under = (min: number, pairs: string[][]) => pairs.filter(([a, b]) => ratio(t[a], t[b]) < min).map(([a, b]) => `${a} on ${b} ${ratio(t[a], t[b]).toFixed(2)}`)
    expect(under(4.5, [...on(['color-ink', 'color-muted', 'color-faint', 'color-accent', 'color-warning', 'color-danger']), ['color-on-accent', 'color-accent'], ['on-sticker', 'sticker'], ['color-on-danger', 'color-danger']])).toEqual([])
    expect(under(3, on(['color-border-2', 'q-lossless', 'q-top', 'q-fair', 'plug-in', 'plug-out']))).toEqual([])
    // Each step of quality is told from the next by depth alone.
    expect(ratio(t['q-lossless'], t['q-top'])).toBeGreaterThan(1.9)
    expect(ratio(t['q-top'], t['q-fair'])).toBeGreaterThan(1.9)
    // The sticker is never mistaken for a depth of ink.
    expect(ratio(t.sticker, t['color-bg'])).toBeGreaterThan(2.7)
  })
  it('is ink and card, and one orange that means “this needs you”, and a green and a red for one dot', () => {
    const coloured = [...Object.entries(light), ...Object.entries(dark)].filter(([, hex]) => { const c = rgb(hex); return Math.max(...c) - Math.min(...c) > 4 }).map(([n]) => n)
    expect([...new Set(coloured)].sort()).toEqual(['color-danger', 'color-warning', 'plug-in', 'plug-out', 'sticker'])
    // The two of the player's dot, and nothing else.
    expect(read('ui.module.css').match(/var\(--plug-\w+\)/g)).toEqual(['var(--plug-in)', 'var(--plug-out)'])
  })
  it('has no gradients', () => { expect(read('ui.module.css') + read('palette.css')).not.toMatch(/gradient\(/) })
})
