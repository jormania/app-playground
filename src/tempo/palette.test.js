import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(process.cwd(), 'src/tempo/palette.css'), 'utf8')
const tokens = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
const [lightCss, darkCss] = css.split(":root[data-theme='dark']")
const light = tokens(lightCss)
const dark = { ...light, ...tokens(darkCss) }
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

describe('the palette', () => {
  const lum = (hex) => {
    const [r, g, b] = rgb(hex).map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  it.each([['light', light], ['dark', dark]])('reads at 4.5:1, %s', (_, t) => {
    const pairs = [
      ...['color-ink', 'color-muted', 'color-faint', 'color-accent', 'color-danger'].flatMap((c) =>
        ['color-bg', 'color-surface', 'tp-top'].map((on) => [c, on])),
      ['color-on-accent', 'color-accent'],
      ['color-muted', 'color-surface-2'],
      ['color-ink', 'tp-soft'],
      ['tp-on-effort', 'tp-effort'],
    ]
    expect(pairs.filter(([a, b]) => ratio(t[a], t[b]) < 4.5)).toEqual([])
    // The Move ring is read across a room and in the sun.
    expect(ratio(t['tp-on-effort'], t['tp-effort'])).toBeGreaterThan(5.5)
  })

  it('is one family, blue-green; only an error and the last stretch of a Move may leave it', () => {
    const hue = (hex) => {
      const [r, g, b] = rgb(hex)
      const max = Math.max(r, g, b), min = Math.min(r, g, b)
      if (max === min) return null
      const h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4
      return (h * 60 + 360) % 360
    }
    const stray = [...Object.entries(light), ...Object.entries(dark)].filter(([name, hex]) => {
      const h = hue(hex)
      return !/danger|ember/.test(name) && h != null && (h < 180 || h > 205)
    })
    expect(stray).toEqual([])
  })
})
