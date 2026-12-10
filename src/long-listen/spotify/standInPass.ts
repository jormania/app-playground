import type { Comparison, Programme } from '../domain/types'
import type { Repo } from '../store/repo'
import { passing } from '../curation/api'
import { SpotifyUnavailable, type SpotifyClient } from './client'
import { SpotifyAuthError } from './auth'
import { MATCHER_VERSION } from './match'
import { needsLook, spotifyCandidates, verifyProgramme } from './verify'

/** What the pass needs of the journey: a stand-in, the curator's next choice. */
export interface StandInChooser {
  compare(programmeId: string, itemId: string, opts: { mustBeOnSpotify?: boolean; replace?: boolean; replaceOf?: string }): Promise<Comparison>
}

/** Stand-ins one work may have tried in all, the first included: two ranked lists of five (journey.ts holds the same cap). */
export const MAX_STAND_INS = 10

/**
 * Every work of a programme playable from the start (December 2026). Nine
 * weeks showed one in five of the curator's recordings missing from
 * Spotify, and the works waiting on them were the ones left unheard: a
 * stand-in was asked for only when that work came into view on the page.
 * Now, once a programme's recordings are looked up, each one Spotify lacks
 * gets its stand-in at once. Since 10 December 2026 the curator never sees
 * what Spotify has (Developer Policy III.14, from 7 January 2027): it ranks
 * five recordings it believes Spotify carries, and a stand-in Spotify
 * couldn't match is replaced by the next, with no call, then by a fresh
 * list, up to MAX_STAND_INS in all. Spotify is still searched here, in code,
 * so a work Spotify has nothing of is noted and costs no call; it is not
 * searched again until the matcher changes. Returns how many stand-ins were
 * chosen.
 *
 * One work at a time: each is a curator call. A failure in passing (offline,
 * the curator busy, Spotify signed out) stops the pass, and what is left waits
 * for the next open. A failure on its merits (an answer that won't validate)
 * is that work's alone: it is noted and not paid for again until the matcher
 * changes, and the other works carry on. One pass a programme at a time: a
 * second asked for meanwhile (the page reloading as stand-ins arrive) shares
 * the first, so a stand-in just chosen is never replaced unseen.
 */
const running = new Map<string, Promise<number>>()
export function standInPass(repo: Repo, spotify: SpotifyClient, chooser: StandInChooser, programmeId: string, onEach?: () => void): Promise<number> {
  const now = running.get(programmeId)
  if (now) return now
  const pass = runPass(repo, spotify, chooser, programmeId, onEach).finally(() => running.delete(programmeId))
  running.set(programmeId, pass)
  return pass
}

/** Works being found a stand-in now, as "programmeId:itemId": the page says so while it waits. */
const lookingFor = new Set<string>()
const lookingListeners = new Set<() => void>()
function looking(key: string, on: boolean) {
  if (on) lookingFor.add(key)
  else lookingFor.delete(key)
  for (const l of lookingListeners) l()
}
export function isLookingFor(programmeId: string, itemId: string): boolean {
  return lookingFor.has(`${programmeId}:${itemId}`)
}
export function onLookingChange(l: () => void): () => void {
  lookingListeners.add(l)
  return () => { lookingListeners.delete(l) }
}

async function runPass(repo: Repo, spotify: SpotifyClient, chooser: StandInChooser, programmeId: string, onEach?: () => void): Promise<number> {
  if (!spotify.connected) return 0
  let chosen = 0
  // A round a stand-in: each one chosen is looked up in the next round, and one Spotify can't match replaced.
  for (let round = 0; round < MAX_STAND_INS; round++) {
    await verifyProgramme(repo, spotify, programmeId, onEach)
    const p = await repo.programmes.require(programmeId)
    const due = await worksWanting(repo, p)
    if (!due.length) break
    let thisRound = 0
    for (const { itemId, replaceOf, proposed, recordingId } of due) {
      const noneKey = `standin:none:${recordingId}:${MATCHER_VERSION}`
      const failedKey = `standin:failed:${recordingId}:${replaceOf ?? ''}:${MATCHER_VERSION}`
      if (await repo.marks.get(noneKey) || await repo.marks.get(failedKey)) continue
      const key = `${programmeId}:${itemId}`
      looking(key, true)
      try {
        // Whether Spotify has the work at all: asked here, in code, and never passed to the curator.
        const candidates = await spotifyCandidates(spotify, proposed, 1)
        if (!candidates.length) {
          await repo.marks.put({ id: noneKey, at: new Date().toISOString() })
          continue
        }
        // Replacing: only the stand-in seen lost here, never one chosen since.
        await chooser.compare(programmeId, itemId, { mustBeOnSpotify: true, replace: Boolean(replaceOf), ...(replaceOf ? { replaceOf } : {}) })
        chosen++
        thisRound++
        onEach?.()
      } catch (e) {
        if (passing(e) || e instanceof SpotifyUnavailable || e instanceof SpotifyAuthError) return chosen
        await repo.marks.put({ id: failedKey, at: new Date().toISOString() })
      } finally {
        looking(key, false)
      }
    }
    if (!thisRound) break
  }
  // The last round's stand-ins, looked up so they play.
  if (chosen) await verifyProgramme(repo, spotify, programmeId, onEach)
  return chosen
}

/** The works whose recording Spotify lacks and that have no stand-in that plays (or none yet). */
async function worksWanting(repo: Repo, p: Programme): Promise<{ itemId: string; recordingId: string; proposed: Programme['sections'][number]['items'][number]['proposed']; replaceOf?: string }[]> {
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
      out.push({ itemId: item.id, recordingId: item.recordingId, proposed: item.proposed, replaceOf: standIn!.id })
    } else {
      out.push({ itemId: item.id, recordingId: item.recordingId, proposed: item.proposed })
    }
  }
  return out
}
