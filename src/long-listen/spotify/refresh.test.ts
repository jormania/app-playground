import { describe, expect, it, vi } from 'vitest'
import { Repo, memoryStore } from '../store/repo'
import type { Recording } from '../domain/types'
import type { SpotifyClient } from './client'
import { MATCHER_VERSION } from './match'
import { dueForRefresh, refreshSpotifyDetails } from './refresh'

const NOW = '2026-12-10T20:00:00.000Z'
const OLD = '2026-10-01T20:00:00.000Z'
const FRESH = '2026-12-01T20:00:00.000Z'

const rec = (id: string, albumId: string, matchedAt: string, over: Partial<NonNullable<Recording['spotify']>> = {}): Recording => ({
  id, workId: 'w1', soloistIds: [], verification: 'verified', albumId,
  spotify: {
    albumId, albumName: 'Old name', albumUri: `spotify:album:${albumId}`, imageUrl: 'old.jpg', artistNames: ['Old'],
    trackIds: ['t1', 't2'], trackUris: ['u1', 'u2'], trackNames: ['I', 'II'], confidence: 'strong', matchedAt, ...over,
  },
} as unknown as Recording)

const album = (id: string) => ({ id, name: 'New name', uri: `spotify:album:${id}`, release_date: '1990', images: [{ url: 'new.jpg', width: 640 }], artists: [{ name: 'Boulez' }], copyrights: [{ type: 'P', text: '℗ 1990 DG' }] })
const tracks = [
  { id: 't1', uri: 'u1', name: 'La mer: I. De l’aube à midi sur la mer', duration_ms: 540000, artists: [{ name: 'Boulez' }] },
  { id: 't2b', linked_from: { id: 't2' }, uri: 'u2b', name: 'La mer: II. Jeux de vagues', duration_ms: 400000, artists: [{ name: 'Boulez' }] },
]

function client(over: Partial<Record<'albumIfThere' | 'albumTracks', unknown>> = {}) {
  return { connected: true, albumIfThere: vi.fn(async (id: string) => album(id)), albumTracks: vi.fn(async () => tracks), ...over } as unknown as SpotifyClient
}

describe('Spotify’s details, read again after a month', () => {
  it('picks the ones older than thirty days, oldest first', () => {
    const due = dueForRefresh([rec('a', 'x', FRESH), rec('b', 'x', OLD), rec('c', 'x', FRESH, { refreshedAt: OLD })], NOW)
    expect(due.map((r) => r.id)).toEqual(['b', 'c'])
  })

  it('reads the album and tracks again by their ids, keeping the match', async () => {
    const repo = new Repo(memoryStore())
    await repo.recordings.put(rec('a', 'alb', OLD, { confirmedByListener: OLD }))
    await repo.albums.put({ id: 'alb', name: 'Old name', artistNames: [], recordingIds: ['a'] })
    const spotify = client()
    expect(await refreshSpotifyDetails(repo, spotify, NOW)).toBe(1)
    const r = await repo.recordings.require('a')
    expect(r.spotify).toMatchObject({ albumName: 'New name', imageUrl: 'new.jpg', trackIds: ['t1', 't2'], trackUris: ['u1', 'u2b'], artistNames: ['Boulez'], durationMs: 940000, confirmedByListener: OLD, refreshedAt: NOW })
    expect((await repo.albums.get('alb'))?.name).toBe('New name')
    expect(spotify.albumIfThere).toHaveBeenCalledTimes(1)
    // Read now: not again until another month has passed.
    expect(await refreshSpotifyDetails(repo, spotify, NOW)).toBe(0)
  })

  it('drops the details of an album Spotify no longer has, and looks for the recording afresh', async () => {
    const repo = new Repo(memoryStore())
    await repo.recordings.put(rec('a', 'gone', OLD))
    await repo.albums.put({ id: 'gone', name: 'Old name', artistNames: [], recordingIds: ['a'] })
    await repo.marks.put({ id: `sweep:${MATCHER_VERSION}`, at: OLD })
    await refreshSpotifyDetails(repo, client({ albumIfThere: vi.fn(async () => null) }), NOW)
    const r = await repo.recordings.require('a')
    expect(r.spotify).toBeUndefined()
    expect(r.albumId).toBeUndefined()
    expect(r.verification).toBe('unchecked')
    expect(await repo.albums.get('gone')).toBeUndefined()
    expect(await repo.marks.get(`sweep:${MATCHER_VERSION}`)).toBeUndefined()
  })

  it('drops them when one of the work’s tracks is gone from the album', async () => {
    const repo = new Repo(memoryStore())
    await repo.recordings.put(rec('a', 'alb', OLD))
    await refreshSpotifyDetails(repo, client({ albumTracks: vi.fn(async () => tracks.slice(0, 1)) }), NOW)
    expect((await repo.recordings.require('a')).verification).toBe('unchecked')
  })

  it('stops at a rate limit and leaves the rest for the next start', async () => {
    const { SpotifyUnavailable } = await import('./client')
    const repo = new Repo(memoryStore())
    await repo.recordings.put(rec('a', 'one', OLD))
    await repo.recordings.put(rec('b', 'two', OLD))
    const spotify = client({ albumIfThere: vi.fn(async () => { throw new SpotifyUnavailable('busy', 'slow down') }) })
    expect(await refreshSpotifyDetails(repo, spotify, NOW)).toBe(0)
    expect(spotify.albumIfThere).toHaveBeenCalledTimes(1)
    expect((await repo.recordings.require('a')).spotify?.albumName).toBe('Old name')
  })

  it('lets go of albums no recording points at', async () => {
    const repo = new Repo(memoryStore())
    await repo.albums.put({ id: 'orphan', name: 'x', artistNames: [], recordingIds: [] })
    await refreshSpotifyDetails(repo, client(), NOW)
    expect(await repo.albums.get('orphan')).toBeUndefined()
  })
})
