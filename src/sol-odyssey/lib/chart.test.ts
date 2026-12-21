import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { chartDays, dayLabel, journeyPoints } from './chart'
import { PRESETS } from './theme'
import { BEARINGS, LEGS, bearingFor, legFor } from '../content/voyage'
import type { CheckinRecord } from './checkins'

const START = '2026-12-06'
const rec = (over: Partial<CheckinRecord>): CheckinRecord => ({
  id: 'x', date: START, dayIndex: 1, done: true, oneLine: 'went', friction: '', sentToBuddy: false, ...over,
})

describe('chartDays', () => {
  it('reads a kept day, a day that passed, today and the days ahead', () => {
    const days = chartDays(START, [rec({}), rec({ date: '2026-12-07', dayIndex: 2, done: false })], 4)
    expect(days).toHaveLength(42)
    expect(days.slice(0, 5).map((d) => d.state)).toEqual(['done', 'open', 'open', 'today', 'ahead'])
    expect(days.map((d) => d.reached).lastIndexOf(true)).toBe(3)
  })

  it('has nothing open before Day 1 and nothing ahead after Day 42', () => {
    expect(chartDays(START, [], -3).every((d) => d.state === 'ahead' && !d.reached)).toBe(true)
    expect(chartDays(START, [], 44).every((d) => d.state === 'open' && d.reached)).toBe(true)
  })

  it('says the day in words', () => {
    const days = chartDays(START, [rec({ sentToBuddy: true })], 1)
    expect(dayLabel(days[0]!)).toBe('Day 1, today, done, buddy told')
    expect(dayLabel(days[1]!)).toBe('Day 2, ahead')
  })
})

describe('journeyPoints', () => {
  it('keeps every star inside the drawing, however many there are', () => {
    for (const n of [0, 1, 2, 5, 30]) {
      const pts = journeyPoints(n)
      expect(pts).toHaveLength(n)
      for (const p of pts) {
        expect(p.x).toBeGreaterThan(10)
        expect(p.x).toBeLessThan(390)
        expect(p.y).toBeGreaterThan(10)
        expect(p.y).toBeLessThan(100)
      }
    }
  })
})

describe('the voyage', () => {
  it('has six weeks and a different line for each of the forty-two days', () => {
    expect(LEGS.map((l) => l.week)).toEqual([1, 2, 3, 4, 5, 6])
    expect(new Set(BEARINGS).size).toBe(42)
    expect(bearingFor(1)).toBe(BEARINGS[0])
    expect(bearingFor(99)).toBe(BEARINGS[41])
    expect(legFor(0).week).toBe(1)
  })
})

// Rules of the page (DESIGN.md) that nothing else would catch.
const ROOT = join(process.cwd(), 'src/sol-odyssey')

describe('the page', () => {
  it('uses no Tailwind opacity modifier on a palette colour, since it prints nothing', () => {
    const dead = /\b(?:text|bg|border|ring|fill|decoration|from|to)-(?:accent|energy|success|caution|primary|secondary|tertiary|text|background|border)[a-z-]*\/\d+/
    const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))
    expect(files.filter((f) => dead.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})

describe('the eight palettes', () => {
  const css = readFileSync(join(ROOT, 'styles/tokens.css'), 'utf8')
  const palette = (id: string) => {
    const block = css.match(new RegExp(`\\[data-theme='${id}'\\] \\{\\s*--color-background([^}]*)\\}`))![0]
    return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#\w{6})/g)].map((m) => [m[1]!, m[2]!]))
  }
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }

  it.each(PRESETS.map((p) => [p.id, p] as const))('%s reads at 4.5:1 and matches its swatch', (id, preset) => {
    const c = palette(id)
    const pairs: [string, string][] = [
      ['text-primary', 'background-primary'],
      ['text-secondary', 'background-primary'],
      ['accent', 'background-primary'],
      ['success-ink', 'background-primary'],
      ['caution-ink', 'background-primary'],
      ['accent-contrast', 'accent'],
      ['sky-ink', 'sky-low'],
      ['sky-muted', 'sky-low'],
      ['star', 'sky-low'],
      ['sky', 'star'],
    ]
    expect(pairs.filter(([a, b]) => ratio(c[a]!, c[b]!) < 4.5)).toEqual([])
    expect(preset.swatch).toEqual([c['background-primary'], c.accent, c['text-primary'], c.sky, c.star])
  })
})
