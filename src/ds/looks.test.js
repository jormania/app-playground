import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The contrast every redesigned app promises, for the apps whose palette has no test beside it
// (Law of the Day, Tempo, InFlow, Mat Days, Lexi5, KeyPath and WhereItWent have their own).
// Text 4.5:1 on every surface it stands on: WCAG 1.4.3.
const read = (p) => readFileSync(join(process.cwd(), 'src', p), 'utf8')
const pick = (css) => Object.fromEntries([...css.matchAll(/--(color-[\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1].slice(6), m[2]]))
/** Every top-level rule whose selector matches, merged in order. */
const block = (css, selector) => Object.assign({}, ...[...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter((m) => m[1].split(',').some((s) => s.trim() === selector)).map((m) => pick(m[2])))
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const low = (t, inks, grounds, min = 4.5) => inks.flatMap((i) => grounds.map((g) => [i, g]))
  .filter(([i, g]) => !(t[i] && t[g] && ratio(t[i], t[g]) >= min))
  .map(([i, g]) => `${i} on ${g} ${t[i] && t[g] ? ratio(t[i], t[g]).toFixed(2) : 'missing'}`)

const INK = ['text-primary', 'text-secondary', 'accent', 'success-ink', 'caution-ink']
const PAGE = ['background-primary', 'background-secondary']

describe('Daily Stoic', () => {
  const css = read('daily-stoic/styles/tokens.css')
  const light = block(css, ':root')
  it.each([['light', light], ['dark', { ...light, ...block(css, ":root[data-theme='dark']") }]])('reads, %s', (_, t) => {
    expect([...low(t, INK, PAGE), ...low(t, ['accent-contrast'], ['accent'])]).toEqual([])
  })
})

describe('Sol Odyssey', () => {
  const css = read('sol-odyssey/styles/tokens.css')
  const root = block(css, ':root')
  const themes = [...css.matchAll(/^\[data-theme='([\w-]+)'\]/gm)].map((m) => m[1]).filter((t, i, all) => all.indexOf(t) === i)
  it('has its eight palettes', () => { expect(themes).toHaveLength(8) })
  it.each(themes)('reads, %s', (name) => {
    const t = { ...root, ...block(css, `[data-theme='${name}']`) }
    expect([
      ...low(t, INK, PAGE),
      ...low(t, ['accent-contrast'], ['accent']),
      ...low(t, ['sky-ink', 'sky-muted', 'star'], ['sky', 'sky-low']),
    ]).toEqual([])
  })
})

describe('Loom', () => {
  const css = read('loom/loom.css')
  it.each(['dark', 'light'])('reads, %s', (name) => {
    const t = block(css, `:root[data-theme="${name}"]`)
    expect(low(t, ['ink', 'muted', 'faint'], ['bg', 'surface', 'surface-2'])).toEqual([])
  })
})

// Settings and the mixer are read with the light on. The words of a running night stay fainter on purpose.
describe('Yoru', () => {
  const css = read('yoru/yoru.css')
  it.each(['storm', 'moonlight', 'candlelight'])('reads, %s', (name) => {
    const t = block(css, `:root[data-yoru-palette="${name}"]`)
    expect([...low(t, ['ink', 'accent'], ['bg', 'surface']), ...low(t, ['muted'], ['bg']), ...low(t, ['on-accent'], ['accent'])]).toEqual([])
  })
})

describe('The Long Listen', () => {
  const css = read('long-listen/styles/palette.css').split('@media print')[0]
  const main = block(css, ':root')
  const side = { ...main, ...block(css, ':root[data-line="side"]:not([data-theme="dark"]):not([data-listening])') }
  const dark = { ...main, ...block(css, ':root[data-listening]') }
  it.each([['main hall', main], ['side room', side], ['listening', dark], ['listening, side room', { ...dark, ...block(css, ':root[data-line="side"][data-listening]') }]])('reads, %s', (_, t) => {
    expect([...low(t, ['ink', 'muted', 'faint', 'accent', 'success', 'warning', 'danger'], ['bg', 'surface']), ...low(t, ['on-accent'], ['accent'])]).toEqual([])
  })
})
