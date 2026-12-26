import { describe, expect, it } from 'vitest'
import type { ProposedRecording } from '../domain/types'

// 26 December 2026, from the owner's side-room backup and Spotify's catalogue: the curator's album is "C'era una volta il
// West (Once Upon a Time in the West)"; Spotify lists Morricone's own as "C'era una volta il West" (6Q0Xdny28zEcpMDMYUI8nd).
// Spotify's search reads "C'era" as one word, so a query of "c era …" never finds it — matcher 17 still said not found.
const p: ProposedRecording = { composer: 'Ennio Morricone', work: 'Once Upon a Time in the West', conductor: 'Ennio Morricone', ensemble: 'Ennio Morricone', soloists: [], year: '1969', album: "C'era una volta il West (Once Upon a Time in the West)" }
const own = { id: '6Q0X', name: "C'era una volta il West", album_type: 'album', total_tracks: 12, release_date: '1972', uri: 'spotify:album:6Q0X', artists: [{ name: 'Ennio Morricone' }] }
const tracks = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, uri: `spotify:track:w${i}`, name: i ? `Cue ${i}` : "C'era una volta il West", track_number: i + 1, disc_number: 1, duration_ms: 180_000, artists: [{ name: 'Ennio Morricone' }] }))
// As Spotify answers: the album only to its name as written, a compilation's song to everything.
const client = (asked: string[]) => ({
  connected: true,
  searchAlbums: async (q: string) => { asked.push(q); return q.includes("C'era") ? [own] : [] },
  searchTracks: async () => [{ id: 'p', uri: 'u', name: 'Once Upon A Time In The West', artists: [{ name: 'Ennio Morricone' }], album: { id: 'para', name: 'Paradiso', album_type: 'album', total_tracks: 14, artists: [{ name: 'Hayley Westenra' }] } }],
  album: async () => own,
  albumTracks: async () => tracks,
})

describe('Once Upon a Time in the West, the original album', () => {
  it('is searched by its title as written, and found whole', async () => {
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'not-found', checkedWith: 17 } as never)
    const asked: string[] = []
    const out = await verifyRecording(repo, client(asked) as never, 'r', p, 'now')
    expect(asked[0]).toBe("morricone C'era una volta il West")
    expect(out.recording.verification).toBe('verified')
    expect(out.recording.spotify?.albumId).toBe('6Q0X')
    expect(out.recording.spotify?.trackIds).toHaveLength(12)
  })

  it('tries the English title in the brackets too, and never a billing like "(Original Soundtrack)"', async () => {
    const { albumSearchQueries } = await import('./match')
    expect(albumSearchQueries(p)).toContain('morricone Once Upon a Time in the West')
    expect(albumSearchQueries({ ...p, album: 'Arrival (Original Motion Picture Soundtrack)' }).some((q) => /Soundtrack/.test(q))).toBe(false)
  })
})
