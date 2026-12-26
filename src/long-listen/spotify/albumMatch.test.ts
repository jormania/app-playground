import { describe, expect, it, vi } from 'vitest'
import { albumAgrees, albumQueries, matchAlbum, workTracks, type SpotifyTrackLike } from './match'
import type { ProposedRecording } from '../domain/types'

const billed = "Le Fabuleux destin d'Amélie Poulain (Bande originale du film)"
const track = { id: 't', name: "Comptine d'un autre été, l'après-midi", uri: 'spotify:track:t', artists: [{ name: 'Yann Tiersen' }], album: { id: 'a', name: billed, artists: [{ name: 'Yann Tiersen' }] } } as unknown as SpotifyTrackLike
const proposal = (album: string) => ({ composer: 'Yann Tiersen', work: 'Amélie', album, soloists: [{ name: 'Yann Tiersen', instrument: 'piano' }] }) as unknown as ProposedRecording

describe('an album named across an elision (version 13)', () => {
  it('finds "Amélie" in d’Amélie Poulain, and searches by the word', () => {
    expect(albumAgrees('Amélie', billed)).toBe('probable')
    expect(matchAlbum(track, proposal('Amélie'))).toBe('probable')
    expect(albumQueries(proposal('Amélie'))[0]).toBe('tiersen amelie')
  })
  it('reads the full French title, with its French billing, as the album', () => {
    expect(matchAlbum(track, proposal("Le Fabuleux Destin d'Amélie Poulain (Original Motion Picture Soundtrack)"))).toBe('strong')
    expect(albumQueries(proposal("Le Fabuleux Destin d'Amélie Poulain"))[0]).toBe('tiersen le fabuleux destin amelie poulain')
  })
  it('still turns away another album', () => {
    expect(albumAgrees('Amélie', 'Dust Lane')).toBe('none')
  })
})

describe('a work Spotify titles its own way', () => {
  const art = [{ name: 'György Ligeti' }, { name: 'Jonathan Nott' }, { name: 'Berlin Philharmonic' }]
  const names = ['Ligeti: Lontano', 'Ligeti: Atmosphères', 'Ligeti: San Francisco Polyphony', 'Ligeti: Romanian Concerto: I. Andantino', 'Ligeti: Romanian Concerto: II. Allegro vivace', 'Ligeti: Romanian Concerto: III. Adagio ma non troppo', 'Ligeti: Romanian Concerto: IV. Molto vivace']
  const tracks = names.map((name, i) => ({ id: `t${i}`, uri: `spotify:track:t${i}`, name, artists: art, track_number: i + 1, disc_number: 1, duration_ms: 1000, album: { id: 'a', name: 'Ligeti : Project Vol.2' } })) as unknown as SpotifyTrackLike[]
  const p = { composer: 'György Ligeti', work: 'Concert Românesc', performers: ['Berliner Philharmoniker', 'Jonathan Nott'] } as unknown as ProposedRecording

  it('takes every movement under the track’s own title, not the first alone (Concert Românesc)', () => {
    expect(workTracks(tracks, tracks[3], p.work, p).map((t) => t.name)).toEqual(names.slice(3))
  })

  it('keeps one movement when the proposal is that movement', () => {
    const one = { ...p, work: 'Andantino from the Romanian Concerto' } as ProposedRecording
    expect(workTracks(tracks, tracks[3], one.work, one)).toHaveLength(1)
  })
})

describe('an album as the work, searched as an album (Once Upon a Time in the West, December 2026)', () => {
  // Spotify's track results for the title were all compilations of its theme: the original soundtrack never came up,
  // and a single song from another record stood in for a forty-minute score.
  it('finds the original soundtrack among albums, and takes all its tracks', async () => {
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r1', workId: 'w', soloistIds: [], character: [], verification: 'unchecked' } as never)
    const ost = { id: 'ost', uri: 'spotify:album:ost', name: 'Once Upon a Time in The West (Original Soundtrack Track) - Remastered', artists: [{ name: 'Ennio Morricone' }], release_date: '1968' }
    const compilation = { id: 'cmp', name: 'Paradiso', artists: [{ name: 'Hayley Westenra' }, { name: 'Ennio Morricone' }] }
    const ostTracks = ['Once Upon a Time in the West', 'As a Judgement', 'Farewell to Cheyenne', 'The Transgression'].map((name, i) => ({ id: `o${i}`, uri: `spotify:track:o${i}`, name, track_number: i + 1, disc_number: 1, duration_ms: 10 * 60_000, artists: [{ name: 'Ennio Morricone' }], album: ost }))
    const spotify = {
      connected: true,
      searchAlbums: vi.fn(async () => [ost]),
      searchTracks: vi.fn(async () => [{ id: 'p1', uri: 'spotify:track:p1', name: 'Once Upon a Time in the West', artists: compilation.artists, album: compilation }]),
      album: vi.fn(async () => ost),
      albumTracks: vi.fn(async () => ostTracks),
    }
    const p = { composer: 'Ennio Morricone', work: 'Once Upon a Time in the West', album: 'Once Upon a Time in the West', soloists: [] } as unknown as ProposedRecording
    const out = await verifyRecording(repo, spotify as never, 'r1', p, 'now')
    expect(out.recording.spotify?.albumId).toBe('ost')
    expect(out.recording.spotify?.trackIds).toEqual(['o0', 'o1', 'o2', 'o3'])
    expect(spotify.searchTracks).not.toHaveBeenCalled()
  })
})
