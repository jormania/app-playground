import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIR = join(process.cwd(), 'src/end-credits/styles')
const bare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '')
const palette = bare(readFileSync(join(DIR, 'palette.css'), 'utf8'))
const sheets = readdirSync(DIR).filter((f) => f.endsWith('.module.css')).map((f) => bare(readFileSync(join(DIR, f), 'utf8'))).join('\n')
const [lightCss, darkCss] = palette.split(':root[data-theme="dark"]')
const all = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const light = all(lightCss)
const dark = { ...light, ...all(darkCss) }
const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
const lum = (c: number[]) => { const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: string, b: string) => { const [hi, lo] = [lum(hex(a)), lum(hex(b))].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

// How it reads in the light of any poster is held for all the sisters in src/collection/collection.test.ts.
describe('End Credits’ palette', () => {
  it.each([['light', light], ['dark', dark]])('can be read on every ground, %s', (_, t) => {
    const low = ['color-ink', 'color-muted', 'color-faint', 'color-warning'].flatMap((n) => ['color-bg', 'color-surface', 'color-surface-2'].filter((g) => ratio(t[n], t[g]) < 4.5).map((g) => `${n} on ${g}`))
    expect(low).toEqual([])
    expect(ratio(t['on-sticker'], t.sticker)).toBeGreaterThan(4.5)
  })
  it('has one strong colour, the subtitle, and never gives it to a button', () => {
    const strong = [...Object.entries(light), ...Object.entries(dark)].filter(([, v]) => { if (!/^#[0-9a-f]{6}$/i.test(v)) return false; const c = hex(v); return Math.max(...c) - Math.min(...c) > 40 }).map(([n]) => n)
    expect([...new Set(strong)].filter((n) => !/^(sticker|color-(warning|danger))$/.test(n))).toEqual([])
    for (const [, name, css] of sheets.matchAll(/\.(main|plain|small|link|go)(?:\s*\{)([^}]*)\}/g)) expect(css, name).not.toMatch(/--sticker/)
  })
  it('only hints at films: no textures, nothing in a frame, nothing too small to read', () => {
    expect(palette + sheets).not.toMatch(/url\(|feTurbulence/)
    expect([...sheets.matchAll(/([^{}]+)\{[^}]*[;\s]border:\s*(?=[^\s0])[^;}]+/g)].map((m) => m[1].trim())).toEqual([])
    expect(Math.min(...[...sheets.matchAll(/font-size:\s*(?:clamp\()?([\d.]+)rem/g)].map((m) => Number(m[1]) * 16))).toBeGreaterThanOrEqual(12)
  })
})
