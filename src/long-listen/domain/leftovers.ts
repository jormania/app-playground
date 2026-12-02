import type { Comparison, ListeningEvent, Programme, WeekKey } from './types'
import { listeningState } from './listening'
import { heardAs, standInsOf } from './standIns'

export interface StillWaiting {
  workId: string
  composer: string
  work: string
  programmeId: string
  weekKey: WeekKey
}

/**
 * The works offered in earlier weeks and never begun, newest first, one each
 * (December 2026: about a third of every week's works, and nothing gathered
 * them once the week turned). A work begun, heard or skipped anywhere, in any
 * programme, is not waiting; nor is one from a programme set aside, which
 * the listener turned away from as a whole.
 */
export function stillWaiting(programmes: Programme[], events: ListeningEvent[], comparisons: Comparison[], setAside: Set<string>, beforeWeek: WeekKey): StillWaiting[] {
  const standIns = standInsOf(comparisons)
  const met = new Set<string>()
  for (const p of programmes) for (const i of p.sections.flatMap((s) => s.items)) {
    if (listeningState(events, heardAs(i, p.id, standIns)) !== 'not-started') met.add(i.workId)
    // Brought back this week (or later): on the week's own page, not left behind.
    if (p.weekKey >= beforeWeek) met.add(i.workId)
  }
  const out: StillWaiting[] = []
  const seen = new Set<string>()
  for (const p of [...programmes].filter((x) => x.weekKey < beforeWeek && !setAside.has(x.id)).sort((a, b) => b.weekKey.localeCompare(a.weekKey) || b.createdAt.localeCompare(a.createdAt))) {
    for (const i of p.sections.flatMap((s) => s.items)) {
      if (met.has(i.workId) || seen.has(i.workId)) continue
      seen.add(i.workId)
      out.push({ workId: i.workId, composer: i.proposed.composer, work: i.proposed.work, programmeId: p.id, weekKey: p.weekKey })
    }
  }
  return out
}
