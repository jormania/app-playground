import type { Album, Recording } from '../domain/types'
import type { Repo } from '../store/repo'
import { MATCHER_VERSION, movementTitles, type SpotifyTrackLike } from './match'
import type { SpotifyAlbum, SpotifyClient } from './client'
import { phonographic, stopsThePass } from './verify'

/**
 * Spotify's details are not kept indefinitely (Developer Terms IV.3, December 2026). A recording's
 * Spotify details — the album's name, cover, release date and ℗ line, the credited artists, the
 * tracks' names and lengths — are read again from Spotify once they are older than this, by the ids
 * already held: no search, the match itself unchanged. An album or track Spotify no longer has drops
 * its details, and the recording is looked for afresh.
 */
export const REFRESH_AFTER_DAYS = 30

/** At most this many recordings each start, oldest first; the rest wait for the next. */
const PER_RUN = 40

type WithSpotify = Recording & { spotify: NonNullable<Recording['spotify']> }

/** The details' age, from when they were last read. */
const readAt = (r: WithSpotify): string => r.spotify.refreshedAt ?? r.spotify.matchedAt

/** Recordings whose Spotify details are older than the limit, oldest first. */
export function dueForRefresh(recordings: Recording[], now: string, days = REFRESH_AFTER_DAYS): WithSpotify[] {
  const cutoff = new Date(Date.parse(now) - days * 86_400_000).toISOString()
  return recordings
    .filter((r): r is WithSpotify => Boolean(r.spotify))
    .filter((r) => readAt(r) < cutoff)
    .sort((a, b) => readAt(a).localeCompare(readAt(b)))
}

/** The held tracks found again in the album's list, by id or by the id Spotify relinked from; null if any is gone. */
function runOf(tracks: SpotifyTrackLike[], ids: string[]): SpotifyTrackLike[] | null {
  const run = ids.map((id) => tracks.find((t) => t.id === id || t.linked_from?.id === id))
  return run.every(Boolean) ? (run as SpotifyTrackLike[]) : null
}

/**
 * Read stale Spotify details again (see REFRESH_AFTER_DAYS). Quiet; stops at the first sign-in,
 * connection or rate-limit problem and carries on next start. Albums no recording points at any more
 * are let go. Returns how many recordings changed.
 */
export async function refreshSpotifyDetails(repo: Repo, spotify: SpotifyClient, now = new Date().toISOString(), limit = PER_RUN): Promise<number> {
  if (!spotify.connected) return 0
  const due = dueForRefresh(await repo.recordings.all(), now).slice(0, limit)
  const byAlbum = new Map<string, WithSpotify[]>()
  for (const r of due) byAlbum.set(r.spotify.albumId, [...(byAlbum.get(r.spotify.albumId) ?? []), r])
  let changed = 0
  let dropped = false
  for (const [albumId, recordings] of byAlbum) {
    let album: SpotifyAlbum | null
    let tracks: SpotifyTrackLike[] = []
    try {
      album = await spotify.albumIfThere(albumId)
      if (album) tracks = await spotify.albumTracks(albumId)
    } catch (e) {
      if (stopsThePass(e)) break
      continue
    }
    for (const read of recordings) {
      // Read again: the listener (or a look) may have changed the match while Spotify answered.
      const r = await repo.recordings.get(read.id)
      if (!r?.spotify || r.spotify.albumId !== albumId || readAt(r as WithSpotify) !== readAt(read)) continue
      const run = album ? runOf(tracks, r.spotify.trackIds) : null
      if (!album || !run) {
        const { spotify: _s, albumId: _a, ...bare } = r
        await repo.recordings.put({ ...bare, verification: 'unchecked', checkedAt: now, checkedWith: MATCHER_VERSION })
        dropped = true
      } else {
        const image = [...(album.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url
        await repo.recordings.put({
          ...r,
          spotify: {
            ...r.spotify,
            albumName: album.name,
            albumUri: album.uri,
            releaseDate: album.release_date,
            phonographic: phonographic(album),
            imageUrl: image,
            artistNames: [...new Set(run.flatMap((t) => t.artists.map((a) => a.name)))],
            trackUris: run.map((t) => t.uri),
            trackNames: movementTitles(run.map((t) => t.name)),
            durationMs: run.reduce((n, t) => n + (t.duration_ms ?? 0), 0) || undefined,
            trackDurationsMs: run.every((t) => t.duration_ms) ? run.map((t) => t.duration_ms!) : undefined,
            refreshedAt: now,
          },
        })
      }
      changed++
    }
    await refreshAlbum(repo, albumId, album)
  }
  // A recording looked for afresh needs the background sweep to run again.
  if (dropped) await repo.marks.delete(`sweep:${MATCHER_VERSION}`)
  await letGoOfOrphans(repo)
  return changed
}

/** The album's own record, read again with it — or let go, when Spotify no longer has it. */
async function refreshAlbum(repo: Repo, albumId: string, album: SpotifyAlbum | null): Promise<void> {
  const held = await repo.albums.get(albumId)
  if (!held) return
  if (!album) { await repo.albums.delete(albumId); return }
  const image = [...(album.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url
  const next: Album = { ...held, name: album.name, releaseDate: album.release_date, imageUrl: image, artistNames: album.artists.map((a) => a.name), phonographic: phonographic(album) }
  await repo.albums.put(next)
}

/** Albums no recording points at any more: Spotify's details with nothing to show them for. */
async function letGoOfOrphans(repo: Repo): Promise<void> {
  const held = new Set((await repo.recordings.all()).map((r) => r.spotify?.albumId).filter(Boolean))
  for (const a of await repo.albums.all()) if (!held.has(a.id)) await repo.albums.delete(a.id)
}
