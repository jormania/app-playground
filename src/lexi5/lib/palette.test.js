import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

// Measures the palette in App.module.css rather than trusting it: white ink on the High
// Contrast fills once shipped at 1.93:1.
const css = readFileSync(resolve(__dirname, '../App.module.css'), 'utf8')

function tokens(selector) {
  const start = css.indexOf(`${selector} {`)
  expect(start, selector).toBeGreaterThan(-1)
  const block = css.slice(start, css.indexOf('\n}', start))
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/gi)].map(m => [m[1], m[2]]))
}

const light = tokens(':global(:root)')
const dark = { ...light, ...tokens(':global(:root[data-theme="dark"])') }
const contrast = tokens(':global(:root[data-high-contrast="true"])')

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
// The sheen laid over raised surfaces is white at up to 12%, so fills are measured lit.
const glazed = hex => channels(hex).map(c => c + (255 - c) * 0.06)
const luminance = rgb => rgb
  .map(c => c / 255)
  .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each([
  ['light', light],
  ['dark', dark],
  ['light, high contrast', { ...light, ...contrast }],
  ['dark, high contrast', { ...dark, ...contrast }],
])('palette: %s', (_name, t) => {
  it.each([
    ['--tile-correct', '--tile-correct-ink'],
    ['--tile-present', '--tile-present-ink'],
    ['--tile-absent', '--tile-absent-ink'],
    ['--bone', '--bone-ink'],
    ['--key', '--key-ink'],
    ['--key-absent', '--key-absent-ink'],
  ])('%s carries its ink at 4.5:1', (fill, ink) => {
    expect(ratio(glazed(t[fill]), channels(t[ink]))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['--table', '--table-light', '--table-deep', '--surface-bg', '--color-surface-2'])('text reads on %s', surface => {
    expect(ratio(channels(t[surface]), channels(t['--text-base']))).toBeGreaterThanOrEqual(7)
    expect(ratio(channels(t[surface]), channels(t['--text-subtle']))).toBeGreaterThanOrEqual(4.5)
  })
})
