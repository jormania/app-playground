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

  it.each([['light', light], ['dark', dark]])('has the contrast it promises, %s', (_, t) => {
    const page = ['color-bg', 'color-surface']
    const on = (names) => names.flatMap((c) => page.map((p) => [c, p]))
    const under = (min, pairs) => pairs.filter(([a, b]) => ratio(t[a], t[b]) < min)
    // Text: WCAG 1.4.6 (AAA). Secondary text and errors: 1.4.3 (AA) or better.
    expect(under(7, on(['color-ink', 'color-muted', 'color-accent']))).toEqual([])
    expect(under(4.5, [
      ...on(['color-faint', 'color-danger']),
      ['color-on-accent', 'color-accent'],
      ['color-muted', 'color-surface-2'],
      ['color-ink', 'tp-soft'],
      ['color-accent', 'tp-soft'],
    ])).toEqual([])
    // Rings, lines and the edges of controls: WCAG 1.4.11.
    expect(under(3, on(['tp-ahead', 'tp-ember', 'color-border-2']))).toEqual([])
    // Done and still to come must not blur into one line.
    expect(ratio(t['tp-ahead'], t['color-accent'])).toBeGreaterThan(2)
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

describe('nothing behind the text but flat colour', () => {
  it('has no gradients on the page, the ring, the line or the breathing guide', () => {
    for (const file of ['tempo.css', 'palette.css', ...['CountdownRing', 'RhythmLine', 'BreathGuide', 'Player', 'ModePicker', 'Setup'].map((n) => `components/${n}.module.css`)]) {
      expect(readFileSync(join(process.cwd(), 'src/tempo', file), 'utf8'), file).not.toMatch(/gradient\(/)
    }
    expect(readFileSync(join(process.cwd(), 'src/tempo/components/CountdownRing.jsx'), 'utf8')).not.toMatch(/Gradient/)
  })
})
