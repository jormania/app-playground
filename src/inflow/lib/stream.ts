/**
 * The running line on the Overview: how the period's income has added up, day by day,
 * beside the whole of the period before. Both are cut into the same number of steps, so
 * the same place across the two lines is the same share of the way through.
 */
import { daysBetween } from './dates'

export interface Stream {
  /** Running totals from 0; the current one stops at today. */
  current: number[]
  previous: number[]
  /** Steps in a whole period: `current` may have fewer points than steps + 1. */
  steps: number
}

const MAX_STEPS = 62

function runningTotal(rs: { date: string; amountRon: number }[], from: string, days: number, steps: number, upTo: string | null): number[] {
  const byStep = new Array<number>(steps).fill(0)
  for (const r of rs) {
    const at = daysBetween(from, r.date)
    if (at < 0 || at >= days) continue
    byStep[Math.min(steps - 1, Math.floor((at * steps) / days))] += r.amountRon
  }
  const last = upTo === null ? steps : Math.max(0, Math.min(steps, Math.floor((daysBetween(from, upTo) * steps) / days) + 1))
  const out = [0]
  for (let i = 0; i < last; i++) out.push(out[i] + byStep[i])
  return out
}

/** `today` inside the range stops the line there; a finished period runs to its end. */
export function stream(
  cur: { date: string; amountRon: number }[], before: { date: string; amountRon: number }[],
  range: { from: string; to: string }, prev: { from: string; to: string }, today: string,
): Stream {
  const days = daysBetween(range.from, range.to) + 1
  const prevDays = daysBetween(prev.from, prev.to) + 1
  const steps = Math.min(MAX_STEPS, days)
  const running = today >= range.from && today < range.to
  return {
    current: today < range.from ? [0] : runningTotal(cur, range.from, days, steps, running ? today : null),
    previous: runningTotal(before, prev.from, prevDays, Math.min(MAX_STEPS, prevDays), null),
    steps,
  }
}

/** A curve through the points that never rises above or falls below them: each step eases in and out. */
export function easedPath(points: [number, number][]): string {
  return points.map(([x, y], i) => {
    if (i === 0) return `M${r(x)},${r(y)}`
    const [px, py] = points[i - 1]
    const mid = (px + x) / 2
    return `C${r(mid)},${r(py)} ${r(mid)},${r(y)} ${r(x)},${r(y)}`
  }).join(' ')
}

const r = (n: number) => Math.round(n * 10) / 10

