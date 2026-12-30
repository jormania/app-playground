import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(process.cwd(), 'src/liner-notes/styles', f), 'utf8')
const palette = read('palette.css').replace(/\/\*[\s\S]*?\*\//g, '')
const sheets = (read('ui.module.css') + read('stage.module.css')).replace(/\/\*[\s\S]*?\*\//g, '')
type RGB = number[]
const [lightCss, darkCss] = palette.split(':root[data-theme="dark"]')
const all = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const light = all(lightCss)
const dark = { ...light, ...all(darkCss) }

const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
const lum = (c: RGB) => { const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: RGB, b: RGB) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }

describe('Liner Notes’ palette', () => {
  it('can be read on a sticker', () => {
    for (const t of [light, dark]) expect(ratio(hex(t['on-sticker']), hex(t.sticker))).toBeGreaterThan(4.5)
  })
  it('has no colour of its own but the orange that means “this needs you”', () => {
    const coloured = [...Object.entries(light), ...Object.entries(dark)].filter(([, v]) => { if (!/^#[0-9a-f]{6}$/i.test(v)) return false; const c = hex(v); return Math.max(...c) - Math.min(...c) > 12 }).map(([n]) => n)
    expect([...new Set(coloured)].sort()).toEqual(['color-danger', 'color-warning', 'sticker'])
  })
  it('puts nothing in a box', () => {
    const boxed = [...sheets.matchAll(/^\.(panel|notice|counts button|lines|row|search|note|meter|fader|picked|sticker)(?:\s*\{)([^}]*)\}/gm)].filter(([, , css]) => /(^|[\s;])border: 1|inset 0 0 0|0 0 0 1px|background: var\(--color-surface/.test(css)).map((m) => m[1])
    expect(boxed).toEqual([])
    expect(sheets).not.toMatch(/0 -1px 0/)
  })
  it('has no text too small to read', () => {
    const sizes = [...sheets.matchAll(/font-size:\s*(?:clamp\()?([\d.]+)rem/g)].map((m) => Number(m[1]) * 16)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12)
  })
})
