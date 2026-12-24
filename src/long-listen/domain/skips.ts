import type { Feedback, ListeningEvent, SkipReason } from './types'
import { listeningState } from './listening'

/**
 * Why a work was skipped (24 December 2026), in one optional tap. Three reasons that mean three different things:
 * "Not tonight" is about the evening and says nothing against the music, "Too long" is about length, and "Not my
 * kind of music" is a judgement from outside, often made without hearing a note. Having known it already is the
 * fourth, and is kept where it always was (`Feedback.known`), since it is true of the work whether skipped or not.
 */
export const SKIP_REASONS: { value: SkipReason; label: string }[] = [
  { value: 'not-tonight', label: 'Not tonight' },
  { value: 'too-long', label: 'Too long' },
  { value: 'not-my-kind', label: 'Not my kind of music' },
]

/** The reason as the curator reads it: the words on the chip. */
export const skipWords = (r: SkipReason): string => SKIP_REASONS.find((x) => x.value === r)!.label.toLowerCase()

/**
 * Why this work stands skipped: the last reason given since it was last skipped, or none. A reason belongs to its
 * skip, so one given for an earlier skip, or for a skip since undone, is not read.
 */
export function skipReason(events: ListeningEvent[], feedback: Feedback[], ids: string[], workId: string): SkipReason | undefined {
  if (listeningState(events, ids) !== 'skipped') return undefined
  const since = events.filter((e) => e.kind === 'skipped' && ids.includes(e.recordingId)).reduce((last, e) => (e.at > last ? e.at : last), '')
  const said = feedback.filter((f) => f.skip && f.target.id === workId && f.at >= since).sort((a, b) => a.at.localeCompare(b.at)).pop()?.skip
  return said && said !== 'none' ? said : undefined
}
