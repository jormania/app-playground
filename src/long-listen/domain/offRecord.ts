import type { Feedback, ListeningEvent, Programme } from './types'

/**
 * Evenings off the record (11 December 2026, the owner's ask): a sitting asked for outside the
 * orchestral journal (a composer at its edge, a genre the curator shouldn't learn from) is heard
 * and kept like any other, but nothing heard or said of it reaches the curator: not the taste
 * profile, not the listening it reads, not what is still waiting. Only an evening of its own, beside
 * a week's programme, can be off the record. Turned back on, what was said is read then, as new.
 */
export interface OffRecord {
  programmes: Set<string>
  /** Recordings that belong only to evenings off the record: one shared with a programme on it stays on it. */
  recordings: Set<string>
}

export function offRecordOf(programmes: Pick<Programme, 'id' | 'sitting' | 'sections'>[]): OffRecord {
  const off = programmes.filter((p) => p.sitting?.offRecord)
  const recordingsOf = (ps: typeof programmes) => new Set(ps.flatMap((p) => p.sections.flatMap((x) => x.items.map((i) => i.recordingId))))
  const on = recordingsOf(programmes.filter((p) => !p.sitting?.offRecord))
  return {
    programmes: new Set(off.map((p) => p.id)),
    recordings: new Set([...recordingsOf(off)].filter((id) => !on.has(id))),
  }
}

export function feedbackOnRecord(feedback: Feedback[], off: OffRecord): Feedback[] {
  if (!off.programmes.size) return feedback
  return feedback.filter((f) => !(
    (f.programmeId && off.programmes.has(f.programmeId))
    || (f.target.type === 'programme' && off.programmes.has(f.target.id))
    || ((f.target.type === 'recording' || f.target.type === 'interpretation') && off.recordings.has(f.target.id))
  ))
}

export function eventsOnRecord(events: ListeningEvent[], off: OffRecord): ListeningEvent[] {
  if (!off.programmes.size) return events
  return events.filter((e) => !((e.programmeId && off.programmes.has(e.programmeId)) || off.recordings.has(e.recordingId)))
}
