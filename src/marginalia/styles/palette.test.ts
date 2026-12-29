import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = join(process.cwd(), 'src/marginalia/styles')
const bare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')
const palette = bare(readFileSync(join(DIR, 'palette.css'), 'utf8'))
const sheets = readdirSync(DIR).filter((f) => f.endsWith('.module.css')).map((f) => bare(readFileSync(join(DIR, f), 'utf8'))).join('\n')
type RGB = number[]
const [lightCss, darkCss] = palette.split(':root[data-theme="dark"]')
const all = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const light = all(lightCss)
const dark = { ...light, ...all(darkCss) }
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
const over = (top: string, under: RGB): RGB => { const [r, g, b, a] = top.match(/[\d.]+/g)!.map(Number); return [r, g, b].map((x, i) => x * a + under[i] * (1 - a)) }
const lum = (c: RGB) => { const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: RGB, b: RGB) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

describe('Marginalia’s palette', () => {
  it.each([['light', light], ['dark', dark]])('can be read, %s', (_, t) => {
    const grounds = ['color-bg', 'color-surface', 'color-surface-2', 'page']
    const low = (min: number, names: string[], on = grounds) => names.flatMap((n) => on.filter((g) => ratio(hex(t[n]), hex(t[g])) < min).map((g) => `${n} on ${g}`))
    expect(low(4.5, ['color-ink', 'color-muted', 'color-faint', 'color-warning', 'pencil'])).toEqual([])
    expect(low(3, ['color-border-2'], ['color-bg', 'color-surface', 'page'])).toEqual([])
    expect(ratio(hex(t['color-on-accent']), hex(t['color-accent']))).toBeGreaterThan(4.5)
    expect(ratio(hex(t['color-muted']), over(t['wash-2'], hex(t['color-bg'])))).toBeGreaterThan(4.5)
    // Your words, on the pencil's own wash.
    expect(ratio(hex(t['color-ink']), over(t['pencil-soft'], hex(t.page)))).toBeGreaterThan(4.5)
  })
  it.each([['light', light], ['dark', dark]])('can be read on the lit book, on the cloth and on the stamp, %s', (_, t) => {
    for (const ground of ['lit-page', 'lit-low']) for (const ink of ['lit-ink', 'lit-muted', 'lit-faint', 'lit-pencil']) expect(ratio(hex(t[ink]), hex(t[ground])), `${ink} on ${ground}`).toBeGreaterThan(4.5)
    // The weave and the hover lighten the cloth a little.
    for (const ground of ['cloth', 'cloth-deep']) for (const ink of ['gilt', 'gilt-soft']) expect(ratio(hex(t[ink]), over('rgba(255, 240, 200, 0.17)', hex(t[ground]))), `${ink} on ${ground}`).toBeGreaterThan(4.5)
    expect(ratio(hex(t.stamp), hex(t.page))).toBeGreaterThan(4.5)
    // What was read of a book stands out from what wasn't.
    expect(ratio(hex(t['color-accent']), hex(t['color-surface-2']))).toBeGreaterThan(3)
  })
  it('gives strong colour to the materials only, and never the pencil or the stamp to a button', () => {
    const strong = [...Object.entries(light), ...Object.entries(dark)].filter(([, v]) => { if (!/^#[0-9a-f]{6}$/i.test(v)) return false; const c = hex(v); return Math.max(...c) - Math.min(...c) > 60 }).map(([n]) => n)
    expect([...new Set(strong)].filter((n) => !/^(cloth|gilt|wood|pencil|stamp|lit|rule|page-edge|color-(accent|warning|danger|success|ring))/.test(n))).toEqual([])
    for (const [, name, css] of sheets.matchAll(/\.(main|plain|small|link|tabs[^{]*|go)(?:\s*\{)([^}]*)\}/g)) expect(css, name).not.toMatch(/--pencil|--stamp/)
    expect([...sheets.matchAll(/([^{}]+)\{[^}]*--stamp/g)].map((m) => m[1].trim())).toEqual(['.slip time'])
  })
  it('has no text too small to read', () => {
    const sizes = [...sheets.matchAll(/font-size:\s*(?:clamp\()?([\d.]+)rem/g)].map((m) => Number(m[1]) * 16)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12)
  })
})
