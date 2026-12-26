import { describe, expect, it } from 'vitest'
import { matchTrack, workTracks, type SpotifyTrackLike } from './match'
import type { ProposedRecording } from '../domain/types'

// 26 December 2026: Spotify's own titles for Nott's Ligeti Project Vol. 2 (album 6u6xyeAYduVoORqSEb2y1Y), with the
// composer's name before the work. The earlier fixture had none, and the owner's Concert Românesc still played one movement.
const album = { id: '6u6x', name: 'Ligeti : Project Vol.2 - Lontano, Atmosphères, Apparitions, San Francisco Polyphony & Concert Românesc' }
const names = ['Ligeti: Lontano', 'Ligeti: Atmosphères', 'Ligeti: Apparitions: I. Lento', 'Ligeti: Apparitions: II. Agitato', 'Ligeti: San Francisco Polyphony',
  'Ligeti: Romanian Concerto: I. Andantino', 'Ligeti: Romanian Concerto: II. Allegro vivace', 'Ligeti: Romanian Concerto: III. Adagio, ma non troppo', 'Ligeti: Romanian Concerto: IV. Molto vivace']
const tracks: SpotifyTrackLike[] = names.map((name, i) => ({ id: `t${i}`, uri: `u${i}`, name, track_number: i + 1, disc_number: 1, duration_ms: 180_000,
  artists: [{ name: 'György Ligeti' }, { name: 'Jonathan Nott' }, { name: 'Berlin Philharmonic' }], album }))
const p: ProposedRecording = { composer: 'György Ligeti', work: 'Concert Românesc', orchestra: 'Berliner Philharmoniker', conductor: 'Jonathan Nott', soloists: [] }

describe('Concert Românesc billed "Ligeti: Romanian Concerto: I. Andantino"', () => {
  it('takes all four movements from the first', () => {
    expect(workTracks(tracks, tracks[5], p.work, p).map((t) => t.id)).toEqual(['t5', 't6', 't7', 't8'])
  })
  it('takes all four from any of them', () => {
    expect(workTracks(tracks, tracks[7], p.work, p).map((t) => t.id)).toEqual(['t5', 't6', 't7', 't8'])
  })
  it('never matches another work on the album', () => {
    expect(matchTrack(tracks[0], p).level).toBe('none')
  })
})

describe('Concert Românesc saved with one movement, looked at again', () => {
  const one = { albumId: '6u6x', albumName: album.name, albumUri: 'spotify:album:6u6x', artistNames: ['Jonathan Nott'], trackIds: ['t5'], trackUris: ['u5'], trackNames: ['Ligeti: Romanian Concerto: I. Andantino'], trackDurationsMs: [181_400], durationMs: 181_400, confidence: 'strong', matchedAt: 'then' }
  const client = () => ({ connected: true, searchTracks: async () => tracks, searchAlbums: async () => [], album: async () => ({ ...album, uri: 'spotify:album:6u6x', artists: [{ name: 'György Ligeti' }] }), albumTracks: async () => tracks.map(({ album: _a, ...t }) => t) })
  for (const [how, extra] of [['confirmed by the listener', { confirmedByListener: 'then' }], ['matched by the app', {}]] as const) {
    it(`takes all four, ${how}`, async () => {
      const { verifyRecording } = await import('./verify')
      const { Repo, memoryStore } = await import('../store/repo')
      const repo = new Repo(memoryStore())
      await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'verified', albumId: '6u6x', checkedWith: 13, spotify: { ...one, ...extra } } as never)
      const out = await verifyRecording(repo, client() as never, 'r', p, 'now')
      expect(out.recording.spotify?.trackIds).toEqual(['t5', 't6', 't7', 't8'])
    })
  }
})

it('takes all four from an album-tracks list, which gives no album on its tracks', () => {
  const bare = tracks.map(({ album: _a, ...t }) => t)
  expect(workTracks(bare, bare[5], p.work, p).map((t) => t.id)).toEqual(['t5', 't6', 't7', 't8'])
})
