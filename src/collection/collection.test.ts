import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(process.cwd(), 'src')
const read = (f: string) => readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
type RGB = number[]
const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const [ours, oursDark] = read('collection/collection.css').split(':root[data-theme="dark"]')
const palettes = ['liner-notes', 'marginalia'].flatMap((app) => {
  const [day, night] = read(`${app}/styles/palette.css`).split(':root[data-theme="dark"]')
  const light = { ...tokens(ours), ...tokens(day) }
  return [[`${app}, light`, light], [`${app}, dark`, { ...light, ...tokens(oursDark), ...tokens(night) }]] as [string, Record<string, string>][]
})
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
/** OKLCH to the screen's colours, clipped as a browser clips them. */
function oklch(l: number, c: number, h: number): RGB {
  const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3)
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
    .map((x) => Math.max(0, Math.min(1, x))).map((x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
}
const over = (top: string, under: RGB): RGB => { const [r, g, b, a] = top.match(/[\d.]+/g)!.map(Number); return [r, g, b].map((x, i) => x * a + under[i] * (1 - a)) }
const lum = (c: RGB) => { const [r, g, b] = c.map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: RGB, b: RGB) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
const HUES = Array.from({ length: 24 }, (_, i) => i * 15)
/** The strongest colour a cover gives (src/shared/coverLight.ts). */
const STRONGEST = 0.17

describe('the look the two apps share', () => {
  it.each(palettes)('can be read in the light of any cover: %s', (_, t) => {
    const lit = (name: string, h: number): RGB => { const m = /^oklch\(([\d.]+) calc\(var\(--c\) \* ([\d.]+)\) var\(--h\)\)$/.exec(t[name]); return m ? oklch(Number(m[1]), STRONGEST * Number(m[2]), h) : hex(t[name]) }
    const glow = (n: 1 | 2) => (h: number) => oklch(Number(t[`glow-l${n}`]), STRONGEST * Number(t[`glow-c${n}`]), h)
    const worst = (a: string, on: (h: number) => RGB) => Math.min(...HUES.map((h) => ratio(lit(a, h), on(h))))
    const grounds: Record<string, (h: number) => RGB> = { page: () => hex(t['color-bg']), surface: () => hex(t['color-surface']), glow: glow(1), 'second glow': glow(2) }
    const inks = ['color-ink', 'color-muted', 'color-faint', 'color-warning', ...(t.pencil ? ['pencil'] : [])]
    expect(inks.flatMap((n) => Object.entries(grounds).filter(([, g]) => worst(n, g) < 4.5).map(([g]) => `${n} on ${g}: ${worst(n, grounds[g]).toFixed(2)}`))).toEqual([])
    // A button is the ink, thinned, with ink on it.
    expect(['wash', 'wash-2'].filter((w) => worst('color-ink', (h) => over(t[w], glow(1)(h))) < 4.5)).toEqual([])
    // Where the light is strongest: behind a section.
    for (const n of ['color-ink', 'color-muted']) expect(worst(n, (h) => lit('lamp-soft', h)), n).toBeGreaterThan(4.5)
    expect(worst('lamp', () => hex(t['color-surface']))).toBeGreaterThan(3)
    expect(['plug-in', 'plug-out', 'color-border-2'].filter((n) => ratio(hex(t[n]), hex(t['color-bg'])) < 3)).toEqual([])
    expect(ratio(hex(t['color-on-accent']), hex(t['color-accent']))).toBeGreaterThan(4.5)
  })
  it('keeps green and red for the dot in the bar', () => {
    const all = read('collection/collection.module.css') + ['liner-notes', 'marginalia'].map((a) => readdirSync(join(root, a, 'styles')).filter((f) => f.endsWith('.module.css')).map((f) => read(`${a}/styles/${f}`)).join('')).join('')
    expect(all.match(/var\(--plug-\w+\)/g)).toEqual(['var(--plug-in)', 'var(--plug-out)'])
  })
  it('leaves a link that is a button the colour of its words', () => {
    expect(read('collection/collection.module.css')).toMatch(/\.app :where\(a\) \{ color: inherit/)
    expect(read('collection/collection.module.css')).not.toMatch(/\.app a \{/)
  })
  it('puts nothing in a box', () => {
    const css = read('collection/collection.module.css')
    expect([...css.matchAll(/([^{}]+)\{[^}]*[;\s]border:\s*(?=[^\s0])[^;}]+/g)].map((m) => m[1].trim())).toEqual([])
  })
  it('is changed here: neither app draws the frame, the menu or a button again', () => {
    for (const app of ['liner-notes', 'marginalia']) {
      const own = read(`${app}/styles/ui.module.css`)
      expect([...own.matchAll(/^\.(levels|timeline|header|brand|tabs|tag|there|title|main|plain|small|icon|link|back|leds|beside|sisters|page|sticker|stickers|counts|checks|passed|jobs|job|acts|path_|handover|doneList|labelled|note)\s*\{/gm)].map((m) => `${app}: .${m[1]}`)).toEqual([])
    }
  })
  it('is used by these two and nobody else', () => {
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p] })
    const users = files(root).filter((p) => /\.(jsx?|tsx?)$/.test(p) && !p.includes(join('src', 'collection')) && /from '[./]+\/collection\/|import '[./]+\/collection\//.test(readFileSync(p, 'utf8'))).map((p) => p.slice(root.length + 1).split('/')[0])
    expect([...new Set(users)].sort()).toEqual(['liner-notes', 'marginalia'])
  })
})
