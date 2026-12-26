import { readJson, removeJson, writeJson } from '../../shared/storage'
import { SpotifyUnavailable, type SpotifyClient } from './client'

/**
 * One standing playlist, "The Long Listen" (26 December 2026, the owner's ask): every Play fills it with the work
 * and plays from it, so a single "Exclude from your taste profile" in Spotify keeps all the app's listening out of
 * Discover Weekly and the rest. Kept on this device, shared by both rooms; a device without it makes its own.
 * Anything that goes wrong with the playlist falls back to playing the tracks directly: Play never fails for it.
 */
export const STANDING_KEY = 'long-listen:standing-playlist'
export const STANDING_NAME = 'The Long Listen'
const DESCRIPTION = 'Played by The Long Listen, refilled with the work each time you press Play. In its ⋯ menu, choose “Exclude from your taste profile” to keep this listening out of your recommendations.'

export interface Standing { id: string; url: string; uris: string[] }

export function standingPlaylist(): Standing | null {
  const s = readJson<Partial<Standing> | null>(STANDING_KEY, null)
  return s && typeof s.id === 'string' && s.id ? { id: s.id, url: typeof s.url === 'string' ? s.url : `https://open.spotify.com/playlist/${s.id}`, uris: Array.isArray(s.uris) ? s.uris.filter((u): u is string => typeof u === 'string') : [] } : null
}

const can = (spotify: SpotifyClient) => typeof spotify.hasScope === 'function' && spotify.hasScope('playlist-modify-private') && typeof spotify.writePlaylist === 'function'

/** The playlist holding exactly these tracks, made or refilled; null when it can't be. */
async function filled(spotify: SpotifyClient, uris: string[]): Promise<string | null> {
  const held = standingPlaylist()
  if (held && held.uris.join() === uris.join()) return `spotify:playlist:${held.id}`
  const write = async (id?: string) => {
    const made = await spotify.writePlaylist(STANDING_NAME, DESCRIPTION, uris, id, (m) => writeJson(STANDING_KEY, { ...m, uris: [] }))
    writeJson(STANDING_KEY, { ...made, uris })
    return `spotify:playlist:${made.id}`
  }
  try {
    return await write(held?.id)
  } catch {
    if (!held) return null
    // Deleted in Spotify, or no longer ours: made afresh, once.
    removeJson(STANDING_KEY)
    try { return await write() } catch { return null }
  }
}

/** Play these tracks through the standing playlist when it's on and allowed; otherwise as they are. */
export async function playThrough(spotify: SpotifyClient, uris: string[], from: number, positionMs: number, deviceId: string | undefined, on: boolean): Promise<void> {
  const context = on && uris.length && can(spotify) ? await filled(spotify, uris) : null
  if (!context) return spotify.play(uris, from, positionMs, deviceId)
  try {
    await spotify.play(uris, from, positionMs, deviceId, context)
  } catch (e) {
    // No device or no Premium is the listener's to fix, with or without the playlist.
    if (e instanceof SpotifyUnavailable && (e.reason === 'no-device' || e.reason === 'premium' || e.reason === 'signed-out')) throw e
    await spotify.play(uris, from, positionMs, deviceId)
  }
}
