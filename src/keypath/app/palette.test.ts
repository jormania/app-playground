import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// contrast.css, measured: every text colour on every background it sits on.
const css = readFileSync(fileURLToPath(new URL('./contrast.css', import.meta.url)), 'utf8')
const tokens = (theme: string) => {
  const block = css.split(`[data-theme='${theme}'] {`)[1].split('}')[0]
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each(['light', 'dark'])('KeyPath palette, %s', (theme) => {
  const c = tokens(theme)
  const backgrounds = ['color-bg', 'color-bg-sunken', 'color-surface', 'color-surface-2']
  it.each(['color-ink', 'color-muted', 'color-accent', 'color-success', 'color-warning', 'color-danger', 'kp-gold', 'kp-record'])('%s reads on every background', (text) => {
    for (const bg of backgrounds) expect(ratio(c[text], c[bg]), `${text} on ${bg}`).toBeGreaterThanOrEqual(4.5)
  })
  it('a filled button reads, pressed or not', () => {
    for (const bg of ['color-accent', 'color-accent-hover', 'color-success', 'color-danger']) expect(ratio(c['color-on-accent'], c[bg]), bg).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['color-border-2', 'kp-star'])('%s, a shape, shows (3:1)', (shape) => {
    for (const bg of ['color-bg', 'color-surface']) expect(ratio(c[shape], c[bg]), bg).toBeGreaterThanOrEqual(3)
  })
})
