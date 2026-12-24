import type { ProgrammeItem, Recording } from './types'

/**
 * A work no sitting holds (24 December 2026): Richter's *Sleep*, all eight hours, came in a side-room week
 * before works there were held to an hour (curator.js, dropTooLong). Skipping it says nothing of the listener's taste, and
 * its hours would drown everyone else's, so the stats page names it and leaves it out of the figures.
 */
export const MARATHON_MS = 4 * 60 * 60_000

export function isMarathon(item: Pick<ProgrammeItem, 'recordingId' | 'usualMinutes'>, ids: Iterable<string>, recordings: ReadonlyMap<string, Pick<Recording, 'spotify'>>): boolean {
  return (item.usualMinutes ?? 0) * 60_000 >= MARATHON_MS || [...ids].some((id) => (recordings.get(id)?.spotify?.durationMs ?? 0) >= MARATHON_MS)
}
