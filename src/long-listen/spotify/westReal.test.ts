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
    // The maker's whole name first (a band is never its last word, 26 December 2026), the surname after.
    expect(asked[0]).toBe("Ennio Morricone C'era una volta il West")
    expect(asked).toContain("morricone C'era una volta il West")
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

describe('among the albums Spotify bills "Once Upon a Time in the West"', () => {
  // 26 December 2026: as Spotify lists them. Matcher 18 took the fullest — a 32-track compilation of westerns.
  const film = (n: number) => ['The Good, the Bad and the Ugly', 'For a Few Dollars More', 'My Name is Nobody', 'Tepepa'][n % 4]
  const albums = [
    { id: 'comp', name: 'Once Upon a Time in the West - Ennio Morricone Music Collection (The Complete Edition)', album_type: 'compilation', total_tracks: 32, artists: [{ name: 'Ennio Morricone' }] },
    { id: 'solisti', name: 'Once Upon a Time in the West', album_type: 'album', total_tracks: 20, artists: [{ name: 'Solisti e Orchestre del Cinema Italiano' }] },
    { id: 'cello', name: 'Once Upon a Time in the West', album_type: 'album', total_tracks: 16, artists: [{ name: 'Ennio Morricone' }, { name: 'Raphaela Gromes' }] },
    own,
  ]
  const tracksOf: Record<string, { id: string; uri: string; name: string; artists: { name: string }[] }[]> = {
    comp: Array.from({ length: 32 }, (_, i) => ({ id: `c${i}`, uri: `c${i}`, name: `Theme ${i} (From "${film(i)}")`, artists: [{ name: 'Ennio Morricone' }] })),
    solisti: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, uri: `s${i}`, name: `Track ${i}`, artists: [{ name: 'Ennio Morricone' }] })),
    cello: Array.from({ length: 16 }, (_, i) => ({ id: `g${i}`, uri: `g${i}`, name: `Piece ${i}`, artists: [{ name: 'Ennio Morricone' }] })),
    '6Q0X': tracks,
  }

  it('takes Morricone’s own, billed in Italian, over covers and compilations billed in English', async () => {
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'not-found', checkedWith: 18 } as never)
    const c = {
      connected: true,
      // The English title answered first and fullest, the Italian one only to its own words.
      searchAlbums: async (q: string) => (q.includes("C'era") ? [own] : albums.slice(0, 3)),
      searchTracks: async () => [],
      album: async (id: string) => albums.find((a) => a.id === id),
      albumTracks: async (id: string) => tracksOf[id],
    }
    const out = await verifyRecording(repo, c as never, 'r', p, 'now')
    expect(out.recording.spotify?.albumId).toBe('6Q0X')
  })

  it('never takes a compilation of several films’ themes, even alone', async () => {
    const { isThemeCompilation } = await import('./match')
    expect(isThemeCompilation(tracksOf.comp.map((t) => t.name))).toBe(true)
    expect(isThemeCompilation(['Farewell Cheyenne (From "Once Upon a Time in the West")', 'Man with a Harmonica (From "Once Upon a Time in the West")', 'Jill’s Theme'])).toBe(false)
  })
})

describe('when Spotify’s search never returns the composer’s own album', () => {
  it('takes no cover billed with the English title — not found, rather than the wrong record', async () => {
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'verified', checkedWith: 18 } as never)
    const covers = [
      { id: 'cello', name: 'Once Upon a Time in the West', album_type: 'album', total_tracks: 16, artists: [{ name: 'Ennio Morricone' }, { name: 'Raphaela Gromes' }, { name: 'Julian Riem' }] },
      { id: 'solisti', name: 'Once Upon a Time in the West', album_type: 'album', total_tracks: 20, artists: [{ name: 'Solisti e Orchestre del Cinema Italiano' }] },
    ]
    const c = { connected: true, searchAlbums: async () => covers, searchTracks: async () => [], album: async (id: string) => covers.find((a) => a.id === id), albumTracks: async () => tracks }
    const out = await verifyRecording(repo, c as never, 'r', p, 'now')
    expect(out.recording.verification).toBe('not-found')
  })

  it('still takes an album billed only in English when the curator named it so', async () => {
    const { coverOfTranslation } = await import('./match')
    expect(coverOfTranslation({ ...p, album: 'Once Upon a Time in the West' }, 'Once Upon a Time in the West', [{ name: 'Ennio Morricone' }, { name: 'Edda Dell’Orso' }])).toBe(false)
    expect(coverOfTranslation(p, "C'era una volta il West", [{ name: 'Ennio Morricone' }, { name: 'Edda Dell’Orso' }])).toBe(false)
    expect(coverOfTranslation(p, 'Once Upon a Time in the West', [{ name: 'Ennio Morricone' }])).toBe(false)
  })
})

it('leaves an album whose brackets only bill it alone (the side room’s own: Joker, Under the Skin, Amélie)', async () => {
  const { coverOfTranslation } = await import('./match')
  const q = (album: string, composer: string) => ({ ...p, album, composer })
  expect(coverOfTranslation(q('Joker (Original Motion Picture Soundtrack)', 'Hildur Guðnadóttir'), 'Joker (Original Motion Picture Soundtrack)', [{ name: 'Hildur Guðnadóttir' }, { name: 'Sam Slater' }])).toBe(false)
  expect(coverOfTranslation(q('Under the Skin (Original Motion Picture Soundtrack)', 'Mica Levi'), 'Under the Skin', [{ name: 'Mica Levi' }])).toBe(false)
  expect(coverOfTranslation(q('Amélie (Bande originale du film)', 'Yann Tiersen'), "Le fabuleux destin d'Amélie Poulain", [{ name: 'Yann Tiersen' }])).toBe(false)
})
