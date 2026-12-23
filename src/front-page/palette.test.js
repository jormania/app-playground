import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./front-page.css', import.meta.url), 'utf8')
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')

/** The hex tokens of one theme block. */
function tokens(selector) {
  const start = css.indexOf(`\n${selector} {`)
  const block = css.slice(start, css.indexOf('\n}', start))
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]))
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe.each([['light', ':root'], ['dark', ":root[data-theme='dark']"]])('%s palette', (_, selector) => {
  const t = tokens(selector)
  it.each(['bg', 'surface', 'surface-2'])('reads at 4.5:1 on %s', (on) => {
    for (const ink of ['ink', 'muted', 'faint', 'accent', 'bad']) {
      expect(contrast(t[ink], t[on]), `${ink} on ${on}`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('reads on the accent too', () => {
    expect(contrast(t['on-accent'], t.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['on-accent'], t['accent-hover'])).toBeGreaterThanOrEqual(4.5)
  })
  it('matches the browser-chrome colour index.html paints before the CSS arrives', () => {
    expect(html).toContain(t.bg)
  })
})
