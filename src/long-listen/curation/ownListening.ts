import type { Feedback, ListeningEvent, Programme, Recording } from '../domain/types'
import { listeningState } from '../domain/listening'
import { heardAs, standInsOf } from '../domain/standIns'
import { eventsOnRecord, feedbackOnRecord, offRecordOf } from '../domain/offRecord'
import type { Repo } from '../store/repo'

/**
 * The listening the curator is told of: only what the listener said
 * themselves (10 December 2026). Spotify's Terms count user data, a
 * listening history included, as Spotify Content, and its Developer Policy
 * (III.14, from 7 January 2027) forbids putting Spotify Content into an AI
 * model. So the works Spotify saw played (`spotify-recent`) and the ends the
 * app watched in Spotify's player (`app`) stay in the app, on screen; the
 * curator reads the listener's own marks, and a reaction to a recording or
 * its work as its hearing, dated when it was given. A word on a work that
 * stood skipped is the reason for the skip, never a hearing. LONG_LISTEN.md, "Nothing from
 * Spotify goes to the curator". `played` gives, by programme and work, the
 * recording there was to play (`playedIn`), for a word said of the work alone.
 */
export function ownListening(events: ListeningEvent[], feedback: Feedback[], recordings: Pick<Recording, 'id' | 'workId'>[], played: ReadonlyMap<string, string> = new Map()): ListeningEvent[] {
  const mine = events.filter((e) => e.source === 'manual')
  const marked = new Set(mine.filter((e) => e.kind === 'heard').map((e) => e.recordingId))
  const workOf = new Map(recordings.map((r) => [r.id, r.workId]))
  const said: ListeningEvent[] = []
  const hearing = (f: Feedback, recordingId: string, workId: string) => {
    marked.add(recordingId)
    said.push({ id: `said:${f.id}`, at: f.at, kind: 'heard', recordingId, workId, ...(f.programmeId ? { programmeId: f.programmeId } : {}), source: 'manual' })
  }
  for (const f of feedback) {
    const workId = f.target.type === 'recording' && f.reaction ? workOf.get(f.target.id) : undefined
    // A reaction says it was heard; one already marked heard is that same hearing, not another.
    if (workId && !marked.has(f.target.id)) hearing(f, f.target.id, workId)
  }
  // "Loved it", said of the work itself (24 December 2026): without a mark of its own, the curator was told the work
  // had never been begun, and could bring it back as one still waiting.
  for (const f of feedback) {
    if (f.target.type !== 'work' || !f.reaction) continue
    const ids = recordings.filter((r) => r.workId === f.target.id).map((r) => r.id)
    if (ids.some((id) => marked.has(id)) || listeningState(mine.filter((e) => e.at <= f.at), ids) === 'skipped') continue
    const recordingId = played.get(`${f.programmeId}:${f.target.id}`) ?? ids[0]
    if (recordingId) hearing(f, recordingId, f.target.id)
  }
  return [...mine, ...said]
}

/** The recording there was to play of each work in each programme: the stand-in where one was needed. */
export function playedIn(programmes: Programme[], standIns: ReturnType<typeof standInsOf>): Map<string, string> {
  return new Map(programmes.flatMap((p) => p.sections.flatMap((s) => s.items).map((i): [string, string] => [`${p.id}:${i.workId}`, heardAs(i, p.id, standIns).slice(-1)[0]])))
}

/** The listener's own listening, read from the repo, for a curator call: none of it from an evening off the record. */
export async function ownListeningOf(repo: Repo): Promise<ListeningEvent[]> {
  const [events, feedback, recordings, programmes, comparisons] = await Promise.all([repo.events.all(), repo.feedback.all(), repo.recordings.all(), repo.programmes.all(), repo.comparisons.all()])
  const off = offRecordOf(programmes)
  return eventsOnRecord(ownListening(events, feedbackOnRecord(feedback, off), recordings, playedIn(programmes, standInsOf(comparisons))), off)
}

/**
 * Every work met, by the listener's word or by what Spotify saw: only for leaving a work out of what is called still
 * waiting (24 December 2026). A work heard on Spotify and never marked was offered back as one never begun. Never sent,
 * nor anything read from it: the work is simply not there, as one Spotify has no recording of isn't.
 */
export async function everyListeningOf(repo: Repo): Promise<ListeningEvent[]> {
  const [events, programmes, own] = await Promise.all([repo.events.all(), repo.programmes.all(), ownListeningOf(repo)])
  return [...eventsOnRecord(events, offRecordOf(programmes)).filter((e) => e.source !== 'manual'), ...own]
}

/** What the listener said, for a curator call: nothing said of an evening off the record (domain/offRecord.ts). */
export async function feedbackOnRecordOf(repo: Repo): Promise<Feedback[]> {
  const [feedback, programmes] = await Promise.all([repo.feedback.all(), repo.programmes.all()])
  return feedbackOnRecord(feedback, offRecordOf(programmes))
}

/**
 * The listening every screen reads (26 December 2026): all of it, Spotify's and the app's included, with a reaction
 * given and never marked read as its hearing, exactly as the curator is told (`ownListening`). The programme's plate,
 * its running order, Threads, Stats, the Library and the Journal then agree on what was heard. A work standing skipped
 * stays skipped whatever was said of it: the word is the reason for the skip.
 */
export function screenListening(events: ListeningEvent[], feedback: Feedback[], recordings: Pick<Recording, 'id' | 'workId'>[], programmes: Programme[], standIns: ReturnType<typeof standInsOf>): ListeningEvent[] {
  const said = ownListening(events, feedback, recordings, playedIn(programmes, standIns)).filter((e) => e.id.startsWith('said:'))
  return [...events, ...said.filter((e) => listeningState(events, e.recordingId) === 'not-started')]
}

/** `screenListening`, read from the room. */
export async function screenListeningOf(repo: Repo): Promise<ListeningEvent[]> {
  const [events, feedback, recordings, programmes, comparisons] = await Promise.all([repo.events.all(), repo.feedback.all(), repo.recordings.all(), repo.programmes.all(), repo.comparisons.all()])
  return screenListening(events, feedback, recordings, programmes, standInsOf(comparisons))
}
