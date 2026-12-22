import type { PracticeEntry } from '../domain/types'
import { localDate, weekStart } from './practice'

export type DayState = 'done' | 'skipped' | 'open'

/** Every day of a series, and the furthest one settled (practised or skipped): where you are. */
export function daysOf(length: number, done: { has(day: number): boolean }, skipped: { has(day: number): boolean }): { days: DayState[]; here: number } {
  const days: DayState[] = Array.from({ length }, (_, i) => (done.has(i + 1) ? 'done' : skipped.has(i + 1) ? 'skipped' : 'open'))
  let here = length
  while (here > 0 && days[here - 1] === 'open') here--
  return { days, here }
}

export const LINE = { width: 300, height: 26 }

/** Where the breath line is after `day` days: a slow wave, about one breath to every five. */
export function linePoint(day: number, length: number): { x: number; y: number } {
  const inset = 5
  const breaths = Math.min(6, Math.max(2, Math.round(length / 5)))
  const t = length ? day / length : 0
  return {
    x: Math.round((inset + t * (LINE.width - 2 * inset)) * 10) / 10,
    y: Math.round((LINE.height / 2 - 6 * Math.sin(t * breaths * 2 * Math.PI)) * 10) / 10,
  }
}

/** One day's stretch of the line, as an SVG path. */
export function linePath(from: number, to: number, length: number): string {
  const steps = Math.max(2, Math.ceil((to - from) * (length < 10 ? 16 : 6)))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = linePoint(from + ((to - from) * i) / steps, length)
    return `${i ? 'L' : 'M'}${p.x} ${p.y}`
  }).join('')
}

/** How much a day held: 0 nothing, then under 20 minutes, under 40, and longer. */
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

export interface RhythmDay { date: string; minutes: number; depth: Depth; future: boolean }

/** Monday to Sunday of the week `today` is in. */
export function weekDays(history: PracticeEntry[], today: string): RhythmDay[] {
  const by = minutesByDate(history)
  const monday = weekStart(today)
  return Array.from({ length: 7 }, (_, i) => {
    const date = plusDays(monday, i)
    const minutes = by.get(date) ?? 0
    return { date, minutes, depth: depthOf(minutes), future: date > today }
  })
}

/** The last `weeks` weeks, oldest first, each Monday to Sunday: one column of the year. */
export function yearWeeks(history: PracticeEntry[], today: string, weeks = 52): RhythmDay[][] {
  const by = minutesByDate(history)
  const first = plusDays(weekStart(today), -7 * (weeks - 1))
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const date = plusDays(first, w * 7 + d)
    const minutes = by.get(date) ?? 0
    return { date, minutes, depth: depthOf(minutes), future: date > today }
  }))
}
