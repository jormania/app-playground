import type { ListeningEvent, Recording } from '../domain/types'
import { checkBackup, type Repo } from '../store/repo'
import { samePlayers } from './verify'

/**
 * Once, for matcher 13's first look (23 December 2026): it moved recordings to another release of the same
 * players and dropped the plays Spotify had reported on the first. They are only in a backup made before.
 * Offered in the main hall's Settings on a device whose look ran before the fix, until used or waved away.
 */
const DONE = 'repair:listening-dropped'
const FIXED = '2026-12-24T00:00:00Z'

export async function mayHaveLostListening(repo: Repo): Promise<boolean> {
  const look = await repo.marks.get('sweep:13')
  return Boolean(look && look.at < FIXED) && !(await repo.marks.get(DONE))
}

export const listeningSettled = (repo: Repo) => repo.marks.put({ id: DONE, at: new Date().toISOString() })

/** Adds the plays the backup has and this journey lost, and nothing else. Throws, in the listener's words, for a file that isn't one. */
export async function bringBackListening(repo: Repo, backup: unknown): Promise<{ plays: number; recordings: number }> {
  const refused = checkBackup(backup, 'journal')
  if (refused) throw new Error(refused)
  const records = (backup as { records: Record<string, unknown> }).records
  const here = await repo.events.all()
  const ids = new Set(here.map((e) => e.id))
  const back: ListeningEvent[] = []
  for (const [k, v] of Object.entries(records)) {
    if (!k.startsWith('ll:v1:event:')) continue
    const e = v as ListeningEvent
    if (e.source !== 'spotify-recent' || ids.has(e.id)) continue
    // The same session, seen again since.
    if (here.some((x) => x.recordingId === e.recordingId && x.source === e.source && x.playedAt === e.playedAt)) continue
    // Looser than the matcher's own rule (sameRelease): the work heard in full by these players, if in another recording
    // of theirs, was heard. The listener chose the file.
    const then = records[`ll:v1:recording:${e.recordingId}`] as Recording | undefined
    const now = await repo.recordings.get(e.recordingId)
    if (!then || !now || !samePlayers(then, now)) continue
    // "Not this one" said of that album: its plays went with it on purpose.
    if (now.rejectedAlbumIds?.includes(then.spotify?.albumId ?? '')) continue
    back.push(e)
  }
  if (back.length) { await repo.events.putMany(back); await listeningSettled(repo) }
  return { plays: back.length, recordings: new Set(back.map((e) => e.recordingId)).size }
}
