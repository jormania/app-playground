import type { Feedback, ListeningEvent, ListeningState, Programme } from './types'
import { latestFeedback, listeningState, shownState } from './listening'
import { heardAs, itemFeedback } from './standIns'

/** A mark a work: as far as it got, and whether it was loved (components/ShapeStrip.tsx draws it). */
export interface ShapeMark { key: string; state: ListeningState; loved: boolean }

/**
 * The shape of some programmes together (a week with its companions, a visit to a thread): a mark a work, in running
 * order, each work once, read through its stand-in where one played (domain/standIns.ts). One rule for every page.
 */
export function shapeOf(programmes: Programme[], events: ListeningEvent[], feedback: Feedback[], standIns: Map<string, string>): ShapeMark[] {
  const seen = new Set<string>()
  return programmes.flatMap((p) => p.sections.flatMap((x) => x.items).map((item) => ({ p, item })))
    .filter(({ item }) => !seen.has(item.workId) && Boolean(seen.add(item.workId)))
    .map(({ p, item }) => {
      const ids = heardAs(item, p.id, standIns)
      const said = itemFeedback(feedback, ids, item.workId)
      return { key: `${p.id}:${item.id}`, state: shownState(listeningState(events, ids), said.reaction), loved: said.reaction === 'loved' }
    })
}

/** The listener's latest note on a programme as a whole (feedback on the programme itself). */
export function programmeWord(all: Feedback[], programmeId: string): string | undefined {
  const notes = latestFeedback(all.filter((f) => f.target.type === 'programme'), programmeId).notes
  return notes[notes.length - 1]
}
