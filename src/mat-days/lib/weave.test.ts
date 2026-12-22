import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_SERIES } from '../data/series'
import type { PracticeEntry } from '../domain/types'
import { DYES, clothOf, depthOf, matBands, weekCloth, yearCloth } from './weave'

const entry = (date: string, minutes: number): PracticeEntry => ({ id: `${date}-${minutes}`, sessionId: 's', date, minutes, createdAt: date })

describe('a series as a mat', () => {
  it('is unrolled to the last day settled, with days passed over left undyed', () => {
    expect(matBands(7, new Set([1, 2, 5]), new Set([3]))).toEqual({ bands: ['done', 'done', 'skipped', 'open', 'done'], left: 2 })
  })
  it('is all on the roll before Day 1, and off it at the end', () => {
    expect(matBands(4, new Set(), new Set())).toEqual({ bands: [], left: 4 })
    expect(matBands(2, new Set([1, 2]), new Set())).toEqual({ bands: ['done', 'done'], left: 0 })
  })
  it('gives every built-in series a cloth no other has, and yours the same one every time', () => {
    const seen = BUILT_IN_SERIES.map((d) => Object.values(clothOf(d)).join(' '))
    expect(new Set(seen).size).toBe(BUILT_IN_SERIES.length)
    expect(clothOf({ id: 'custom-backs' })).toEqual(clothOf({ id: 'custom-backs' }))
    expect(DYES).toContain(clothOf({ id: 'custom-backs' }).dye)
  })
})

describe('the week and the year', () => {
  it('dyes a day by its minutes, all practices together', () => {
    expect([0, 5, 20, 39, 40].map(depthOf)).toEqual([0, 1, 2, 2, 3])
    const week = weekCloth([entry('2026-12-21', 10), entry('2026-12-21', 15), entry('2026-12-20', 60)], '2026-12-22')
    expect(week.map((d) => d.date.slice(8))).toEqual(['21', '22', '23', '24', '25', '26', '27'])
    expect(week[0]).toMatchObject({ minutes: 25, depth: 2, future: false })
    expect(week[2].future).toBe(true)
  })
  it('ends the year on this week, and crosses New Year and the clock changes without losing a day', () => {
    const year = yearCloth([], '2027-01-01')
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
      ['dye-ink', 'cal-deep'],
      ...DYES.map((d): [string, string] => ['dye-ink', `dye-${d}`]),
    ]
    expect(pairs.filter(([a, b]) => ratio(t[a], t[b]) < 4.5)).toEqual([])
  })
})
