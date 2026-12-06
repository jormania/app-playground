import { describe, it, expect, vi } from 'vitest'
import { billedUnderAnother, matchTrack, workTracks, MATCHER_VERSION, type SpotifyTrackLike } from './match'
import { needsLook, verifyRecording } from './verify'
import type { SpotifyClient } from './client'
import { Repo, memoryStore } from '../store/repo'
import type { ProposedRecording, Recording } from '../domain/types'

// December 2026: Boulez's DG coupling of Berg's Chamber Concerto and Stravinsky's "Dumbarton Oaks". Listen along
// played Berg's three movements as the first half of Stravinsky's concerto: "c. 45′", "movement 4 of 6". The
// curator's title, "Concerto in E-flat \"Dumbarton Oaks\"", read as "concerto" — and so did "Chamber Concerto".
const album = { id: 'dg', name: 'Berg: Chamber Concerto / Stravinsky: Dumbarton Oaks' }
const berg = ['Alban Berg', 'Daniel Barenboim', 'Pinchas Zukerman', 'Ensemble InterContemporain', 'Pierre Boulez']
const strav = ['Igor Stravinsky', 'Ensemble InterContemporain', 'Pierre Boulez']
const make = (names: string[]): SpotifyTrackLike[] => names.map((name, i) => ({
  id: `t${i + 1}`, uri: `spotify:track:t${i + 1}`, name, track_number: i + 1, disc_number: 1, duration_ms: 5 * 60_000,
  artists: (i < 3 ? berg : strav).map((n) => ({ name: n })), album,
}))
const bergMovements = ['I. Thema scherzoso con variazioni', 'II. Adagio', 'III. Rondo ritmico con introduzione']
const stravMovements = ['I. Tempo giusto', 'II. Allegretto', 'III. Con moto']
const billings: Record<string, SpotifyTrackLike[]> = {
  'billed by composer': make([...bergMovements.map((m) => `Berg: Chamber Concerto for Piano, Violin and 13 Wind Instruments - ${m}`), ...stravMovements.map((m) => `Stravinsky: Concerto In E Flat "Dumbarton Oaks" - ${m}`)]),
  'titles alone': make([...bergMovements.map((m) => `Chamber Concerto: ${m}`), ...stravMovements.map((m) => `Concerto in E-Flat Major "Dumbarton Oaks": ${m}`)]),
  'German title': make([...bergMovements.map((m) => `Kammerkonzert für Klavier und Geige mit 13 Bläsern: ${m}`), ...stravMovements.map((m) => `Concerto in E-Flat "Dumbarton Oaks": ${m}`)]),
  'movements alone': make([...bergMovements, ...stravMovements]),
}
const proposal = (work: string): ProposedRecording => ({ composer: 'Igor Stravinsky', work, ensemble: 'Ensemble InterContemporain', conductor: 'Pierre Boulez', soloists: [] })

describe('a coupling of two works (December 2026: Dumbarton Oaks took Berg’s Chamber Concerto)', () => {
  for (const work of ['Concerto in E-flat "Dumbarton Oaks"', 'Concerto in E-flat', 'Dumbarton Oaks']) {
    for (const [how, tracks] of Object.entries(billings)) {
      it(`keeps "${work}" to its own three movements, ${how}`, () => {
        const p = proposal(work)
        expect(workTracks(tracks, tracks[3], p.work, p).map((t) => t.id)).toEqual(['t4', 't5', 't6'])
        // Berg's movements are never the match itself, whatever the album says of Stravinsky.
        for (const b of tracks.slice(0, 3)) expect(matchTrack(b, p).level).toBe('none')
      })
    }
  }

  it('knows the composer a track is billed under, and never mistakes a work’s own title for one', () => {
    const p = proposal('Concerto in E-flat "Dumbarton Oaks"')
    const t = billings['billed by composer']
    expect(billedUnderAnother(p, t[0])).toBe(true)
    expect(billedUnderAnother(p, t[3])).toBe(false)
    // "Má vlast: Vltava" — no one is called Má vlast.
    const vltava = { name: 'Má vlast: Vltava', artists: [{ name: 'Bedřich Smetana' }, { name: 'Rafael Kubelík' }], album: { id: 'x', name: 'Smetana: Má vlast' } }
    expect(billedUnderAnother({ composer: 'Bedřich Smetana', work: 'Vltava' }, vltava)).toBe(false)
    // A transcription billed under its arranger is the arrangement proposed.
    const liszt = { name: 'Liszt: Ständchen', artists: [{ name: 'Franz Liszt' }, { name: 'Someone' }], album: { id: 'y', name: 'Liszt: Schubert Transcriptions' } }
    expect(billedUnderAnother({ composer: 'Franz Schubert', work: 'Ständchen (arranged by Franz Liszt)' }, liszt)).toBe(false)
  })

  it('ends a work where its numbering starts over: one performance, not the encore after it', () => {
    const by = [{ name: 'Pyotr Ilyich Tchaikovsky' }, { name: 'Academy of St Martin in the Fields' }, { name: 'Neville Marriner' }]
    const a = { id: 'x', name: 'Tchaikovsky: Serenade for Strings' }
    const mv = ['I. Pezzo in forma di sonatina', 'II. Valse', 'III. Élégie', 'IV. Finale']
    const names = [...mv.map((m) => `Serenade for Strings in C Major, Op. 48: ${m}`), 'Serenade for Strings in C Major, Op. 48: II. Valse (Live)']
    const tracks = names.map((name, i) => ({ id: `s${i + 1}`, uri: `u${i}`, name, track_number: i + 1, artists: by, album: a }))
    const p: ProposedRecording = { composer: 'Pyotr Ilyich Tchaikovsky', work: 'Serenade for Strings in C major', conductor: 'Neville Marriner', soloists: [] }
    expect(workTracks(tracks, tracks[0], p.work, p).map((t) => t.id)).toEqual(['s1', 's2', 's3', 's4'])
  })

  it('keeps a work in parts whole, though each part counts from 1 again', () => {
    const by = [{ name: 'Arnold Schoenberg' }, { name: 'Pierre Boulez' }]
    const a = { id: 'g', name: 'Schoenberg: Gurre-Lieder' }
    const names = ['Gurre-Lieder, Part I: 1. Orchestral Prelude', 'Gurre-Lieder, Part I: 2. Nun dämpft die Dämm’rung', 'Gurre-Lieder, Part II: 1. Herrgott, weißt du', 'Gurre-Lieder, Part III: 1. Erwacht, König Waldemars Mannen']
    const tracks = names.map((name, i) => ({ id: `g${i + 1}`, uri: `u${i}`, name, track_number: i + 1, artists: by, album: a }))
    const p: ProposedRecording = { composer: 'Arnold Schoenberg', work: 'Gurre-Lieder', conductor: 'Pierre Boulez', soloists: [] }
    expect(workTracks(tracks, tracks[0], p.work, p)).toHaveLength(4)
  })

  it('reads again, within its album, a run the listener confirmed before this matcher', async () => {
    const tracks = billings['billed by composer']
    const p = proposal('Concerto in E-flat "Dumbarton Oaks"')
    const confirmed: Recording = {
      id: 'r1', workId: 'w', soloistIds: [], character: [], verification: 'verified', checkedWith: 10, albumId: 'dg',
      spotify: { albumId: 'dg', albumName: album.name, albumUri: 'spotify:album:dg', artistNames: [], trackIds: tracks.map((t) => t.id), trackUris: tracks.map((t) => t.uri), trackNames: [], confidence: 'probable', matchedAt: 'then', confirmedByListener: 'then' },
    }
    expect(needsLook(confirmed)).toBe(true)
    const repo = new Repo(memoryStore())
    await repo.recordings.put(confirmed)
    const spotify = { connected: true, searchTracks: vi.fn(async () => []), album: vi.fn(), albumTracks: vi.fn(async () => tracks) } as unknown as SpotifyClient
    const out = await verifyRecording(repo, spotify, 'r1', p, 'now')
    expect(out.recording.spotify?.trackIds).toEqual(['t4', 't5', 't6'])
    expect(out.recording.spotify?.trackNames).toEqual(['I. Tempo giusto', 'II. Allegretto', 'III. Con moto'])
    expect(out.recording.spotify?.durationMs).toBe(15 * 60_000)
    // Still theirs: the same album, still confirmed, never searched again.
    expect(out.recording.albumId).toBe('dg')
    expect(out.recording.spotify?.confirmedByListener).toBe('then')
    expect(out.recording.checkedWith).toBe(MATCHER_VERSION)
    expect(spotify.searchTracks).not.toHaveBeenCalled()
    expect(needsLook(out.recording)).toBe(false)
  })
})
