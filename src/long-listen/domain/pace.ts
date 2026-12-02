import type { Comparison, ListeningEvent, Programme, WeekKey } from './types'
import { listeningState } from './listening'
import { heardAs, standInsOf } from './standIns'

/**
 * How much of a week's programme the listener gets to, read from the weeks
 * behind them (December 2026: five or six works of seven to ten). A week's
 * own programme only: not a sitting, not "more of this theme", not the week
 * still running. Begun counts (a symphony left part-way was reached); skipped
 * does not. Undefined with fewer than three weeks to go on.
 */
export function usualWorksReached(programmes: Programme[], events: ListeningEvent[], comparisons: Comparison[], beforeWeek: WeekKey, setAside: Set<string> = new Set()): number | undefined {
  const standIns = standInsOf(comparisons)
  const counts = programmes
    // A programme set aside was turned away from, not listened through: its zero is no week's measure.
    .filter((p) => !p.sitting && !p.extends && !setAside.has(p.id) && p.weekKey < beforeWeek)
    .map((p) => p.sections.flatMap((s) => s.items).filter((i) => {
      const st = listeningState(events, heardAs(i, p.id, standIns))
      return st !== 'not-started' && st !== 'skipped'
    }).length)
  if (counts.length < 3) return undefined
  const sorted = [...counts].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

/** Works heard a week, before there are three weeks to read it from. */
const DEFAULT_REACHED = 6
/** At most this many works are marked: "the last few", never half a programme. */
const MOST_MARKED = 3
/** Never fewer than this many left unmarked. */
const LEAST_KEPT = 4

/**
 * The works of a week's programme marked "if there's time": the last few in
 * the running order, past what the listener usually reaches. The programme
 * keeps its seven to ten works (the listener's choice, December 2026); the
 * marks say which can go unheard without the week being left unfinished.
 * Nothing on a sitting (one evening, sized to its hours), on "more of this
 * theme" (more on request, all of it extra) or on a programme within reach.
 */
export function ifThereIsTime(p: Programme, usual: number | undefined): Set<string> {
  if (p.sitting || p.extends) return new Set()
  const items = p.sections.flatMap((s) => s.items)
  const keep = Math.max(LEAST_KEPT, usual ?? DEFAULT_REACHED, items.length - MOST_MARKED)
  return new Set(items.slice(keep).map((i) => i.id))
}
