// What each of the forty-two days looks like on the chart. Pure: no React, no network.

import { CYCLE_DAYS, isoAddDays } from './charter'
import type { CheckinRecord } from './checkins'

/** done: kept · open: the day passed unmarked · today: still to do · ahead: not yet. */
export type DayState = 'done' | 'open' | 'today' | 'ahead'

export interface ChartDay {
  day: number
  date: string
  state: DayState
  record?: CheckinRecord
  /** Days that have happened can be opened; the rest can't. */
  reached: boolean
  isToday: boolean
}

export function chartDays(startISO: string, records: CheckinRecord[], todayIndex: number): ChartDay[] {
  const byDate = new Map(records.map((r) => [r.date, r]))
  return Array.from({ length: CYCLE_DAYS }, (_, i) => {
    const day = i + 1
    const date = isoAddDays(startISO, i)
    const record = byDate.get(date)
    const state: DayState = record?.done ? 'done' : day === todayIndex ? 'today' : day < todayIndex ? 'open' : 'ahead'
    return { day, date, state, record, reached: day <= todayIndex, isToday: day === todayIndex }
  })
}

const STATE_WORDS: Record<DayState, string> = {
  done: 'done',
  open: 'not done',
  today: 'today, still open',
  ahead: 'ahead',
}

/** The day in words, for a screen reader and the tooltip. */
export function dayLabel(d: ChartDay): string {
  const today = d.isToday && d.state === 'done' ? ', today' : ''
  return `Day ${d.day}${today}, ${STATE_WORDS[d.state]}${d.record?.sentToBuddy ? ', buddy told' : ''}`
}

/** Where the completed Odysseys sit on the look-back sky, in a 400×130 box: evenly across, at
 *  heights that wander without repeating. One alone sits in the middle. */
export function journeyPoints(count: number): { x: number; y: number }[] {
  if (count === 1) return [{ x: 200, y: 55 }]
  const step = Math.min(110, 340 / Math.max(count - 1, 1))
  const left = 200 - (step * (count - 1)) / 2
  return Array.from({ length: count }, (_, i) => ({
    x: Math.round(left + i * step),
    y: Math.round(55 + 34 * Math.sin(i * 2.4 + 1)),
  }))
}
