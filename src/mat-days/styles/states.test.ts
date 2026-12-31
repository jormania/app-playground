// What is chosen, and what can be pressed, is plain to see: WCAG 2.2 AA, and MAT_DAYS.md, "Chosen or not".
// 1.4.11 asks 3:1 of a control's edge and of whatever says it is on; 1.4.3 asks 4.5:1 of the words on it.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(process.cwd(), 'src/mat-days')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const tokens = (css: string) => Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
const [lightCss, darkCss] = read('styles/palette.css').split(":root[data-theme='dark']")
const light = tokens(lightCss)
const dark = { ...light, ...tokens(darkCss) }

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const GROUNDS = ['color-bg', 'color-surface', 'color-surface-2']
/** What fills a chosen control: the accent; for a skipped day, the muted ink; for "practise it again", lavender. */
const FILLS = ['color-accent', 'color-muted', 'sf-lavender-ink']

describe.each([['light', light], ['dark', dark]] as const)('controls, %s', (_, t) => {
  const short = (names: string[], grounds: string[], min: number) => names.flatMap((n) => grounds.map((g) => [n, g]))
    .filter(([n, g]) => !(ratio(t[n], t[g]) >= min)).map(([n, g]) => `${n} on ${g} ${ratio(t[n], t[g]).toFixed(2)}`)

  it('have an edge you can see', () => { expect(short(['color-border-2'], GROUNDS, 3)).toEqual([]) })
  it('stand out from the page when chosen', () => { expect(short(FILLS, GROUNDS, 3)).toEqual([]) })
  it('can be read when chosen', () => {
    expect([...short(['color-on-accent'], ['color-accent'], 4.5), ...short(['color-bg'], ['color-muted'], 4.5)]).toEqual([])
  })
})

describe('every chosen state', () => {
  const sheets = ['components', 'screens'].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith('.css')).map((f) => `${d}/${f}`))
  const rules = sheets.flatMap((f) => [...read(f).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ file: f, selector: m[1].trim(), body: m[2] })))
  const on = rules.filter((r) => /\[aria-(pressed|checked|selected|current)=|\.(\w+On|tab\.on|side\.on|dayTagSkipped|intensityChosen)\b/.test(r.selector))

  it('is marked by a strong fill or bar somewhere, never only by a tint', () => {
    const base = (sel: string) => sel.split(',')[0].match(/\.[\w]+/)![0]
    const groups = new Map<string, string>()
    for (const r of on) groups.set(`${r.file} ${base(r.selector)}`, `${groups.get(`${r.file} ${base(r.selector)}`) ?? ''}${r.body}`)
    expect(groups.size).toBeGreaterThan(12)
    // A favourite's heart is hollow or full, so its shape already says it.
    const shaped = ['components/SessionCard.module.css .favOn']
    const strong = new RegExp(`(background|border|border-color|border-bottom-color|box-shadow):[^;]*var\\(--(${FILLS.join('|')})\\)`)
    expect([...groups].filter(([k, body]) => !shaped.includes(k) && !strong.test(body)).map(([k]) => k)).toEqual([])
  })
})
