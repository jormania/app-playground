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
/** OKLCH to the screen's colours, clipped as a browser clips them. */
function oklch(l: number, c: number, h: number): RGB {
  const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3)
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
    .map((x) => Math.max(0, Math.min(1, x))).map((x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
}
/** A token in the light of a record of this hue, at the strongest a cover can be. */
function lit(value: string, h: number, c = 0.17): RGB {
  const m = /^oklch\(([\d.]+) calc\(var\(--c2?\) \* ([\d.]+)\) var\(--h2?\)\)$/.exec(value)
  return m ? oklch(Number(m[1]), c * Number(m[2]), h) : hex(value)
}
const over = (top: string, under: RGB): RGB => { const [r, g, b, a] = top.match(/[\d.]+/g)!.map(Number); return [r, g, b].map((x, i) => x * a + under[i] * (1 - a)) }
const lum = (c: RGB) => { const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: RGB, b: RGB) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
const HUES = Array.from({ length: 24 }, (_, i) => i * 15)

describe('Liner Notes’ palette', () => {
  it.each([['light', light], ['dark', dark]])('is read in the light of any record, %s', (_, t) => {
    const under = (min: number, a: string, on: (h: number) => RGB) => HUES.map((h) => ratio(lit(t[a], h), on(h))).reduce((m, x) => Math.min(m, x)) < min
    const grounds: Record<string, (h: number) => RGB> = {
      page: () => hex(t['color-bg']), surface: () => hex(t['color-surface']),
      glow: (h) => lit(t['glow-1'], h), 'second glow': (h) => lit(t['glow-2'], h),
    }
    const low = (min: number, names: string[]) => names.flatMap((n) => Object.entries(grounds).filter(([, g]) => under(min, n, g)).map(([g]) => `${n} on ${g}`))
    expect(low(4.5, ['color-ink', 'color-muted', 'color-faint', 'color-warning'])).toEqual([])
    // A button is the ink, thinned, with ink on it.
    expect(['wash', 'wash-2'].filter((w) => under(4.5, 'color-ink', (h) => over(t[w], lit(t['glow-1'], h))))).toEqual([])
    // Where the light is strongest: behind a section, and on the meter's face.
    expect(under(4.5, 'color-ink', (h) => lit(t['lamp-soft'], h))).toBe(false)
    expect(under(4.5, 'color-muted', (h) => lit(t['lamp-soft'], h))).toBe(false)
    expect(under(3, 'lamp', () => hex(t['color-surface']))).toBe(false)
    expect(['plug-in', 'plug-out', 'color-border-2'].filter((n) => under(3, n, () => hex(t['color-bg'])))).toEqual([])
    expect(ratio(hex(t['on-sticker']), hex(t.sticker))).toBeGreaterThan(4.5)
    expect(ratio(hex(t['color-on-accent']), hex(t['color-accent']))).toBeGreaterThan(4.5)
  })
  it('has no colour of its own but the orange that means “this needs you”, and a green and a red for one dot', () => {
    const coloured = [...Object.entries(light), ...Object.entries(dark)].filter(([, v]) => { if (!/^#[0-9a-f]{6}$/i.test(v)) return false; const c = hex(v); return Math.max(...c) - Math.min(...c) > 12 }).map(([n]) => n)
    expect([...new Set(coloured)].sort()).toEqual(['color-danger', 'color-warning', 'plug-in', 'plug-out', 'sticker'])
    // The two of the player's dot, and nothing else.
    expect(sheets.match(/var\(--plug-\w+\)/g)).toEqual(['var(--plug-in)', 'var(--plug-out)'])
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
