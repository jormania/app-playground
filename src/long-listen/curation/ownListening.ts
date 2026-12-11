import type { Feedback, ListeningEvent, Recording } from '../domain/types'
import { eventsOnRecord, feedbackOnRecord, offRecordOf } from '../domain/offRecord'
import type { Repo } from '../store/repo'

/**
 * The listening the curator is told of: only what the listener said
 * themselves (10 December 2026). Spotify's Terms count user data, a
 * listening history included, as Spotify Content, and its Developer Policy
 * (III.14, from 7 January 2027) forbids putting Spotify Content into an AI
 * model. So the works Spotify saw played (`spotify-recent`) and the ends the
 * app watched in Spotify's player (`app`) stay in the app, on screen; the
 * curator reads the listener's own marks, and a reaction to a recording as
 * its hearing, dated when it was given. LONG_LISTEN.md, "Nothing from
 * Spotify goes to the curator".
 */
export function ownListening(events: ListeningEvent[], feedback: Feedback[], recordings: Pick<Recording, 'id' | 'workId'>[]): ListeningEvent[] {
  const mine = events.filter((e) => e.source === 'manual')
  const marked = new Set(mine.filter((e) => e.kind === 'heard').map((e) => e.recordingId))
  const workOf = new Map(recordings.map((r) => [r.id, r.workId]))
  const said: ListeningEvent[] = []
  for (const f of feedback) {
    const workId = f.target.type === 'recording' && f.reaction ? workOf.get(f.target.id) : undefined
    // A reaction says it was heard; one already marked heard is that same hearing, not another.
    if (!workId || marked.has(f.target.id)) continue
    marked.add(f.target.id)
    said.push({ id: `said:${f.id}`, at: f.at, kind: 'heard', recordingId: f.target.id, workId, ...(f.programmeId ? { programmeId: f.programmeId } : {}), source: 'manual' })
  }
  return [...mine, ...said]
}

/** The listener's own listening, read from the repo, for a curator call: none of it from an evening off the record. */
export async function ownListeningOf(repo: Repo): Promise<ListeningEvent[]> {
  const [events, feedback, recordings, programmes] = await Promise.all([repo.events.all(), repo.feedback.all(), repo.recordings.all(), repo.programmes.all()])
  const off = offRecordOf(programmes)
  return eventsOnRecord(ownListening(events, feedbackOnRecord(feedback, off), recordings), off)
}

/** What the listener said, for a curator call: nothing said of an evening off the record (domain/offRecord.ts). */
export async function feedbackOnRecordOf(repo: Repo): Promise<Feedback[]> {
  const [feedback, programmes] = await Promise.all([repo.feedback.all(), repo.programmes.all()])
  return feedbackOnRecord(feedback, offRecordOf(programmes))
}
