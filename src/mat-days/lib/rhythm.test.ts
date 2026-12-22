import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PracticeEntry } from '../domain/types'
import { LINE, daysOf, depthOf, linePath, linePoint, weekDays, yearWeeks } from './rhythm'

const entry = (date: string, minutes: number): PracticeEntry => ({ id: `${date}-${minutes}`, sessionId: 's', date, minutes, createdAt: date })

describe('a series as a breath line', () => {
  it('knows each day, and the furthest one settled', () => {
    expect(daysOf(7, new Set([1, 2, 5]), new Set([3]))).toEqual({ days: ['done', 'done', 'skipped', 'open', 'done', 'open', 'open'], here: 5 })
    expect(daysOf(4, new Set(), new Set()).here).toBe(0)
    expect(daysOf(2, new Set([1, 2]), new Set()).here).toBe(2)
  })
  it('stays inside its drawing, from end to end, for any length of series', () => {
    for (const length of [1, 4, 7, 30, 31, 90]) {
      expect(linePoint(0, length).x).toBeLessThan(linePoint(length, length).x)
      for (let d = 0; d <= length; d++) {
        const p = linePoint(d, length)
        expect(p.x).toBeGreaterThanOrEqual(5)
        expect(p.x).toBeLessThanOrEqual(LINE.width - 5)
        expect(p.y).toBeGreaterThanOrEqual(5)
        expect(p.y).toBeLessThanOrEqual(LINE.height - 5)
      }
    }
  })
  it('draws each day from where the last one ended', () => {
    const end = linePath(3, 4, 30).split('L').at(-1)
    expect(linePath(4, 5, 30).startsWith(`M${end}`)).toBe(true)
  })
})

describe('the week and the year', () => {
  it('weighs a day by its minutes, all practices together', () => {
    expect([0, 5, 20, 39, 40].map(depthOf)).toEqual([0, 1, 2, 2, 3])
    const week = weekDays([entry('2026-12-21', 10), entry('2026-12-21', 15), entry('2026-12-20', 60)], '2026-12-22')
    expect(week.map((d) => d.date.slice(8))).toEqual(['21', '22', '23', '24', '25', '26', '27'])
    expect(week[0]).toMatchObject({ minutes: 25, depth: 2, future: false })
    expect(week[2].future).toBe(true)
  })
  it('ends the year on this week, and crosses New Year and the clock changes without losing a day', () => {
    const year = yearWeeks([], '2027-01-01')
    expect(year).toHaveLength(52)
    expect(year[51][4].date).toBe('2027-01-01')
    const dates = year.flat().map((d) => d.date)
    expect(new Set(dates).size).toBe(364)
    expect([...dates].sort()).toEqual(dates)
  })
})

describe('the palette reads at 4.5:1', () => {
  const css = readFileSync(join(process.cwd(), 'src/mat-days/styles/palette.css'), 'utf8')
  const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
  const [lightCss, darkCss] = css.split(":root[data-theme='dark']")
  const light = tokens(lightCss)
  const dark = { ...light, ...tokens(darkCss) }
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  it.each([['light', light], ['dark', dark]] as const)('%s', (_, t) => {
    const pairs: [string, string][] = [
      ...['color-ink', 'color-muted', 'color-faint', 'color-accent', 'color-warning', 'color-danger', 'sf-lavender-ink'].flatMap((c): [string, string][] => [[c, 'color-bg'], [c, 'color-surface']]),
      ['color-on-accent', 'color-accent'],
      ['color-ink', 'sf-sage-soft'],
      ['color-accent', 'sf-sage-soft'],
      ['color-ink', 'sf-soft'],
      ['color-ink', 'sf-full'],
      ['color-ink', 'sf-lavender-soft'],
      ['sf-lavender-ink', 'sf-lavender-soft'],
    ]
    expect(pairs.filter(([a, b]) => ratio(t[a], t[b]) < 4.5)).toEqual([])
  })
})

describe('one family of colour', () => {
  const css = readFileSync(join(process.cwd(), 'src/mat-days/styles/palette.css'), 'utf8')
  const hue = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    if (max === min) return null
    const h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4
    return (h * 60 + 360) % 360
  }
  it('is green, with lavender beside it; only a warning or a deletion may be warm', () => {
    const named = [...css.matchAll(/--((?:color|sf)-[\w-]+):\s*(#[0-9a-f]{6})/gi)].filter(([, n]) => !/warning|danger/.test(n))
    const stray = named.filter(([, n, hex]) => {
      const h = hue(hex)
      if (h == null) return false
      return /lavender|thumb-b/.test(n) ? h < 235 || h > 275 : h < 85 || h > 170
    })
    expect(stray.map(([, n, hex]) => `${n} ${hex}`)).toEqual([])
  })
})
