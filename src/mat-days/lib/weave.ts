import type { PracticeEntry, SeriesDef } from '../domain/types'
import { localDate, weekStart } from './practice'

/**
 * Every series has a mat of its own: a dye and a weave. The dyes are tokens in
 * styles/palette.css (`--dye-*`), the weaves patterns in components/cloth.module.css.
 */
export type Dye = 'sage' | 'lavender' | 'clay' | 'indigo' | 'ochre' | 'rose'
export type Weave = 'plain' | 'stripe' | 'twill' | 'check' | 'dash'
export interface Cloth { dye: Dye; weave: Weave }

export const DYES: readonly Dye[] = ['sage', 'lavender', 'clay', 'indigo', 'ochre', 'rose']
export const WEAVES: readonly Weave[] = ['stripe', 'twill', 'check', 'dash', 'plain']

/** Chosen so that neighbours on the Series page never share a dye. */
const BUILT_IN: Record<string, Cloth> = {
  'return-2026': { dye: 'rose', weave: 'dash' },
  'prana-2025': { dye: 'ochre', weave: 'twill' },
  'flow-2024': { dye: 'indigo', weave: 'twill' },
  'center-2023': { dye: 'ochre', weave: 'check' },
  'move-2022': { dye: 'clay', weave: 'stripe' },
  'breath-2021': { dye: 'lavender', weave: 'dash' },
  'home-2020': { dye: 'rose', weave: 'check' },
  'dedicate-2019': { dye: 'sage', weave: 'stripe' },
  'true-2018': { dye: 'indigo', weave: 'dash' },
  'revolution-2017': { dye: 'clay', weave: 'twill' },
  'yoga-camp-2016': { dye: 'sage', weave: 'check' },
  '30-days-2015': { dye: 'lavender', weave: 'stripe' },
}

/** A series you made gets one from its id, so it never changes under you. */
export function clothOf(def: Pick<SeriesDef, 'id'>): Cloth {
  const known = BUILT_IN[def.id]
  if (known) return known
  let h = 0
  for (const c of def.id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return { dye: DYES[h % DYES.length], weave: WEAVES[Math.floor(h / DYES.length) % WEAVES.length] }
}

export type Band = 'done' | 'skipped' | 'open'

/**
 * A series as a mat unrolled one day at a time. It is open as far as the last
 * day you settled (practised or skipped); a day passed over inside that stretch
 * is left undyed. What's still on the roll is `left`.
 */
export function matBands(length: number, done: { has(day: number): boolean }, skipped: { has(day: number): boolean }): { bands: Band[]; left: number } {
  const all: Band[] = Array.from({ length }, (_, i) => (done.has(i + 1) ? 'done' : skipped.has(i + 1) ? 'skipped' : 'open'))
  let open = length
  while (open > 0 && all[open - 1] === 'open') open--
  return { bands: all.slice(0, open), left: length - open }
}

/** How deep a day is dyed: 0 none, then under 20 minutes, under 40, and longer. */
export type Depth = 0 | 1 | 2 | 3
export const depthOf = (minutes: number): Depth => (minutes <= 0 ? 0 : minutes < 20 ? 1 : minutes < 40 ? 2 : 3)

export function minutesByDate(history: PracticeEntry[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const h of history) m.set(h.date, (m.get(h.date) ?? 0) + h.minutes)
  return m
}

function plusDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

export interface ClothDay { date: string; minutes: number; depth: Depth; future: boolean }

/** Monday to Sunday of the week `today` is in. */
export function weekCloth(history: PracticeEntry[], today: string): ClothDay[] {
  const by = minutesByDate(history)
  const monday = weekStart(today)
  return Array.from({ length: 7 }, (_, i) => {
    const date = plusDays(monday, i)
    const minutes = by.get(date) ?? 0
    return { date, minutes, depth: depthOf(minutes), future: date > today }
  })
}

/** The last `weeks` weeks, oldest first, each Monday to Sunday: one thread of the year's cloth. */
export function yearCloth(history: PracticeEntry[], today: string, weeks = 52): ClothDay[][] {
  const by = minutesByDate(history)
  const first = plusDays(weekStart(today), -7 * (weeks - 1))
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const date = plusDays(first, w * 7 + d)
    const minutes = by.get(date) ?? 0
    return { date, minutes, depth: depthOf(minutes), future: date > today }
  }))
}
