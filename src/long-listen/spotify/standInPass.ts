import type { Comparison, Programme } from '../domain/types'
import type { Repo } from '../store/repo'
import type { SpotifyClient } from './client'
import { MATCHER_VERSION } from './match'
import { needsLook, spotifyCandidates, verifyProgramme, type SpotifyCandidate } from './verify'

/** What the pass needs of the journey: a stand-in chosen from Spotify's own candidates. */
export interface StandInChooser {
  compare(programmeId: string, itemId: string, opts: { mustBeOnSpotify?: boolean; spotifyCandidates?: SpotifyCandidate[]; replace?: boolean }): Promise<Comparison>
}

/** Stand-ins one work may have in all, the first included (journey.ts holds the same cap). */
export const MAX_STAND_INS = 3

/**
 * Every work of a programme playable from the start (December 2026). Nine
 * weeks showed one in five of the curator's recordings missing from
 * Spotify, and the works waiting on them were the ones left unheard: a
 * stand-in was asked for only when that work came into view on the page.
 * Now, once a programme's recordings are looked up, each one Spotify lacks
 * gets its stand-in at once, chosen from what Spotify really has. A stand-in
 * Spotify couldn't match either is replaced, up to three in all. A work
 * Spotify has nothing of is noted, and not searched again until the matcher
 * changes. Returns how many stand-ins were chosen.
 *
 * One at a time: each is a curator call. A failure stops the pass (offline,
 * the curator busy, Spotify signed out): what is left waits for the next open.
 */
export async function standInPass(repo: Repo, spotify: SpotifyClient, chooser: StandInChooser, programmeId: string, onEach?: () => void): Promise<number> {
  if (!spotify.connected) return 0
  let chosen = 0
  // Twice at most: a stand-in chosen in the first round is looked up, and one Spotify can't match is replaced in the second.
  for (let round = 0; round < 2; round++) {
    await verifyProgramme(repo, spotify, programmeId, onEach)
    const p = await repo.programmes.require(programmeId)
    const due = await worksWanting(repo, p)
    if (!due.length) break
    let thisRound = 0
    for (const { itemId, replace, proposed, recordingId } of due) {
      const noneKey = `standin:none:${recordingId}:${MATCHER_VERSION}`
      if (await repo.marks.get(noneKey)) continue
      try {
        const candidates = await spotifyCandidates(spotify, proposed)
        if (!candidates.length) {
          await repo.marks.put({ id: noneKey, at: new Date().toISOString() })
          continue
        }
        await chooser.compare(programmeId, itemId, { mustBeOnSpotify: true, spotifyCandidates: candidates, replace })
        chosen++
        thisRound++
        onEach?.()
      } catch {
        return chosen
      }
    }
    if (!thisRound) break
  }
  // The last round's stand-ins, looked up so they play.
  if (chosen) await verifyProgramme(repo, spotify, programmeId, onEach)
  return chosen
}

/** The works whose recording Spotify lacks and that have no stand-in that plays (or none yet). */
async function worksWanting(repo: Repo, p: Programme): Promise<{ itemId: string; recordingId: string; proposed: Programme['sections'][number]['items'][number]['proposed']; replace: boolean }[]> {
  const items = p.sections.flatMap((s) => s.items)
  const recs = new Map((await repo.recordings.many(items.map((i) => i.recordingId))).map((r) => [r.id, r]))
  const out = []
  for (const item of items) {
    const rec = recs.get(item.recordingId)
    if (!rec || rec.verification !== 'not-found' || needsLook(rec)) continue
    const cmp = await repo.comparisons.get(`cmp:${p.id}:${item.id}`)
    if (cmp?.standIn) {
      const standIn = cmp.perspectives[1] ? await repo.recordings.get(cmp.perspectives[1].recordingId) : undefined
      const lost = Boolean(standIn && standIn.verification === 'not-found' && !needsLook(standIn))
      if (!lost || (cmp.standInTries ?? 1) >= MAX_STAND_INS) continue
      out.push({ itemId: item.id, recordingId: item.recordingId, proposed: item.proposed, replace: true })
    } else {
      out.push({ itemId: item.id, recordingId: item.recordingId, proposed: item.proposed, replace: false })
    }
  }
  return out
}
