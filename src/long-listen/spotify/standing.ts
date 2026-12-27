import { readJson, removeJson, writeJson } from '../../shared/storage'
import { PlaylistGone, SpotifyUnavailable, type SpotifyClient } from './client'
import type { Repo } from '../store/repo'

/**
 * One standing playlist, "The Long Listen" (26 December 2026, the owner's ask): every Play — and every "open in
 * Spotify" — fills it with the work and plays or opens it, so a single "Exclude from your taste profile" in Spotify
 * keeps all the app's listening out of Discover Weekly and the rest. Kept on this device (shared by both rooms) and
 * in the room's journey as a mark, so the Notion backup carries it and another device refills the same playlist.
 * Anything that goes wrong with the playlist falls back to the tracks themselves: Play never fails for it.
 */
export const STANDING_KEY = 'long-listen:standing-playlist'
/** Set when the playlist is first made here, until the listener has seen the one line about excluding it. */
export const STANDING_NEW_KEY = 'long-listen:standing-new'
export const STANDING_MARK = 'spotify:standing'
export const STANDING_NAME = 'The Long Listen'
const DESCRIPTION = 'Played by The Long Listen, refilled with the work each time you press Play. In its ⋯ menu, choose “Exclude from your taste profile” to keep this listening out of your recommendations.'

export interface Standing { id: string; url: string; uris: string[] }

const urlOf = (id: string) => `https://open.spotify.com/playlist/${id}`

function parse(s: Partial<Standing> | null | undefined): Standing | null {
  return s && typeof s.id === 'string' && s.id ? { id: s.id, url: typeof s.url === 'string' && s.url ? s.url : urlOf(s.id), uris: Array.isArray(s.uris) ? s.uris.filter((u): u is string => typeof u === 'string') : [] } : null
}

export function standingPlaylist(): Standing | null {
  return parse(readJson<Partial<Standing> | null>(STANDING_KEY, null))
}

/** Whether the line about excluding the new playlist is still owed. */
export function standingIsNew(): boolean {
  return readJson<boolean>(STANDING_NEW_KEY, false) === true
}

export function standingSeen(): void {
  removeJson(STANDING_NEW_KEY)
}

/** The device's playlist, else the one the journey carries from another device (restored from the backup). */
async function held(repo?: Repo): Promise<Standing | null> {
  const here = standingPlaylist()
  if (here || !repo) return here
  const mark = parse((await repo.marks.get(STANDING_MARK).catch(() => undefined))?.value as Partial<Standing> | undefined)
  return mark && { ...mark, uris: [] }
}

async function keep(made: { id: string; url: string }, uris: string[], repo?: Repo): Promise<void> {
  writeJson(STANDING_KEY, { ...made, uris })
  const had = repo && parse((await repo.marks.get(STANDING_MARK).catch(() => undefined))?.value as Partial<Standing> | undefined)
  if (repo && had?.id !== made.id) await repo.marks.put({ id: STANDING_MARK, at: new Date().toISOString(), value: { id: made.id, url: made.url } }).catch(() => undefined)
}

const can = (spotify: SpotifyClient) => typeof spotify.hasScope === 'function' && spotify.hasScope('playlist-modify-private') && typeof spotify.writePlaylist === 'function'

/**
 * One fill at a time (27 December 2026): two at once on a device with no playlist yet (the icon and Play, or two
 * quick taps) would each make one, and the listener found two in Spotify.
 */
let filling: Promise<unknown> = Promise.resolve()

/** The playlist holding exactly these tracks, made or refilled; null when it can't be. */
export function fillStanding(spotify: SpotifyClient, uris: string[], repo?: Repo): Promise<Standing | null> {
  const run = filling.then(() => fill(spotify, uris, repo), () => fill(spotify, uris, repo))
  filling = run.catch(() => undefined)
  return run
}

async function fill(spotify: SpotifyClient, uris: string[], repo?: Repo): Promise<Standing | null> {
  if (!uris.length || !can(spotify)) return null
  // Always written, even when this device last filled it with these same tracks (27 December 2026): another device,
  // or Spotify itself, may have refilled it since, and a copy kept here would then play the wrong work. One PUT.
  const known = await held(repo)
  const write = async (id?: string) => {
    const made = await spotify.writePlaylist(STANDING_NAME, DESCRIPTION, uris, id, async (m) => { writeJson(STANDING_NEW_KEY, true); await keep(m, [], repo) })
    await keep(made, uris, repo)
    return { ...made, uris }
  }
  try {
    return await write(known?.id)
  } catch (e) {
    // Made afresh, once, only when Spotify says the playlist is gone (deleted, or not this account's). Offline, a
    // 429 or a hiccup leaves it be: a new one then would leave the listener two (27 December 2026).
    if (!known || !(e instanceof PlaylistGone)) return null
    removeJson(STANDING_KEY)
    try { return await write() } catch { return null }
  }
}

/** Play these tracks through the standing playlist when it's on and allowed; otherwise as they are. */
export async function playThrough(spotify: SpotifyClient, uris: string[], from: number, positionMs: number, deviceId: string | undefined, on: boolean, repo?: Repo): Promise<void> {
  const standing = on ? await fillStanding(spotify, uris, repo) : null
  if (!standing) return spotify.play(uris, from, positionMs, deviceId)
  try {
    await spotify.play(uris, from, positionMs, deviceId, `spotify:playlist:${standing.id}`)
  } catch (e) {
    // No Premium, or signed out, is the listener's to fix, with or without the playlist.
    if (e instanceof SpotifyUnavailable && (e.reason === 'premium' || e.reason === 'signed-out')) throw e
    // Anything else (Spotify still serving the playlist's old contents, so the track asked for isn't in it, which it
    // answers with a 404 that reads like "no device") is tried once with the tracks themselves; their error is the one said.
    await spotify.play(uris, from, positionMs, deviceId)
  }
}

/** Where "open in Spotify" goes: the filled playlist when it's on, else nowhere new (the caller's own link). Waits a moment at most. */
export async function standingUrlFor(spotify: SpotifyClient, uris: string[], on: boolean, repo?: Repo, waitMs = 2500): Promise<string | null> {
  if (!on) return null
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs))
  const standing = await Promise.race([fillStanding(spotify, uris, repo).catch(() => null), timeout])
  return standing?.url ?? null
}
