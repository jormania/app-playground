import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRESETS } from '../wanderlist/theme.js'
import { WANDERLIST_PAIRS } from '../cabinet/lib/appThemes.js'

const root = join(process.cwd(), 'src')
const read = (p) => readFileSync(join(root, p), 'utf8')
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
/** The tokens declared straight inside the rule with this selector. */
const block = (css, selector) => {
  const at = bare(css).split(selector + ' {')[1]
  return Object.fromEntries([...at.slice(0, at.indexOf('}')).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const hue = (hex) => {
  const [r, g, b] = rgb(hex), max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  if (!d) return null
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

const radar = read('radar-b/palette.css'), marquee = read('marquee/palette.css'), wander = read('wanderlist/palette.css')
const PALETTES = [
  ['Radar-B, light', block(radar, ':root')],
  ['Radar-B, dark', block(radar, ":root[data-theme='dark']")],
  ['Marquee, light', block(marquee, ':root')],
  ['Marquee, dark', block(marquee, ":root[data-theme='dark']")],
  ['Wanderlist, atlas-day', block(wander, ':root')],
  ...PRESETS.filter((p) => p.id !== 'atlas-day').map((p) => [`Wanderlist, ${p.id}`, block(wander, `[data-theme="${p.id}"]`)]),
]

describe('the city palettes', () => {
  it.each(PALETTES)('read: text 4.5:1, edges 3:1 — %s', (_, t) => {
    const low = []
    const need = (ink, ground, min) => { if (!(ratio(t[ink], t[ground]) >= min)) low.push(`${ink} on ${ground} ${ratio(t[ink], t[ground]).toFixed(2)}`) }
    for (const ground of ['color-bg', 'color-surface', 'color-surface-2']) {
      for (const ink of ['ink', 'muted', 'faint', 'accent', 'warning', 'danger']) need(`color-${ink}`, ground, 4.5)
      if (t.lit) need('lit', ground, 4.5)
    }
    need('color-on-accent', 'color-accent', 4.5)
    for (const ground of ['color-bg', 'color-surface']) need('color-border-2', ground, 3)
    for (const app of ['radar', 'marquee', 'wanderlist']) need(`city-${app}`, 'color-bg', 3)
    // Said in words in the other two: "in Wanderlist".
    if (t.lit || t.honey) need('city-wanderlist', 'color-bg', 4.5)
    expect(low).toEqual([])
  })

  // Honey, violet, map blue. Trouble, brass, honey in the cell and the sisters' colours are the exceptions.
  it.each([
    [PALETTES[0], 28, 48], [PALETTES[1], 28, 48],
    [PALETTES[2], 265, 292], [PALETTES[3], 262, 292],
    [PALETTES[4], 195, 220], [PALETTES[5], 195, 220],
  ])('keep to one family of colour: %s', ([, t], from, to) => {
    const stray = Object.entries(t).filter(([name, hex]) => {
      const h = hue(hex)
      return !/warning|danger|^lit|^bulb|^city-/.test(name) && h != null && (h < from || h > to)
    })
    expect(stray).toEqual([])
  })

  it.each([['Radar-B', radar], ['Marquee', marquee]])('%s: dark is the same for the phone and for Settings', (_, css) => {
    expect(block(css, ":root:not([data-theme='light'])")).toEqual(block(css, ":root[data-theme='dark']"))
  })

  it('Wanderlist: the page colours and pairs agree wherever they are written', () => {
    const html = readFileSync(join(process.cwd(), 'wanderlist-react.html'), 'utf8')
    for (const p of PRESETS) {
      const t = p.id === 'atlas-day' ? block(wander, ':root') : block(wander, `[data-theme="${p.id}"]`)
      expect(p.barColor, p.id).toBe(t['color-bg'])
      expect(p.swatch, p.id).toEqual([t['color-bg'], t['color-accent'], t['color-ink']])
      expect(html).toContain(`'${p.id}': '${p.barColor}'`)
    }
    expect(WANDERLIST_PAIRS.flat().sort()).toEqual(PRESETS.map((p) => p.id).sort())
  })
})

describe('the shared design', () => {
  it('is only for Radar-B, Marquee and Wanderlist', () => {
    const files = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : [p] })
    const users = files(root).filter((p) => /\.(jsx?|tsx?)$/.test(p) && !p.includes(join('src', 'city')) && /from '[./]+\/city\/|import '[./]+\/city\//.test(readFileSync(p, 'utf8')))
      .map((p) => p.slice(root.length + 1).split(/[\\/]/)[0])
    expect([...new Set(users)].sort()).toEqual(['marquee', 'radar-b', 'wanderlist'])
  })

  it.each(['city/city.css', 'radar-b/radar-b.css', 'marquee/marquee.css', 'wanderlist/wanderlist.css'])('%s: no colours of its own, no capitals, nothing under 11.5px', (file) => {
    const css = bare(read(file))
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css.replace(/::first-letter \{[^}]*\}/g, '')).not.toMatch(/text-transform:\s*uppercase/)
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)(rem|px)/g)].map((m) => Number(m[1]) * (m[2] === 'rem' ? 16 : 1))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(11.5)
  })
})
