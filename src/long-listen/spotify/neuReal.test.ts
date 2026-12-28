import { describe, expect, it } from 'vitest'
import type { ProposedRecording } from '../domain/types'

// 28 December 2026, from the owner's back room and Spotify's catalogue: the curator's record is NEU!'s 1972 debut,
// "NEU!". Spotify has two albums of that title by NEU!: the debut (3noxBQoCT5h9Cvd0syULk7, six tracks, Hallogallo
// first, about 46 minutes) and a 39-track box set (7m6StTtrbnkaC6FkDVNnTe) that opens on the 1986 recordings. Equal in
// title, maker and strength, the fuller won (matcher 22): "Intro", "Dänzing"… played under a note about Hallogallo.
const p: ProposedRecording = { composer: 'NEU!', work: 'NEU!', ensemble: 'NEU!', soloists: [], year: '1972', album: 'NEU!' }
const neu = [{ name: 'NEU!' }]
const debut = { id: '3nox', name: 'NEU!', album_type: 'album', total_tracks: 6, uri: 'spotify:album:3nox', artists: neu }
const box = { id: '7m6S', name: 'NEU!', album_type: 'album', total_tracks: 39, uri: 'spotify:album:7m6S', artists: neu }
const debutTracks = [['Hallogallo', 607426], ['Sonderangebot', 291400], ['Weissensee', 406733], ['Im Glück', 413133], ['Negativland', 587333], ['Lieber Honig', 438533]]
  .map(([name, ms], i) => ({ id: `d${i}`, uri: `spotify:track:d${i}`, name: name as string, track_number: i + 1, disc_number: 1, duration_ms: ms as number, artists: neu }))
const boxNames = ['Intro', 'Dänzing', 'Crazy', 'Drive (Grundfunken)', 'La Bomba (Stop Apartheid World-Wide)', 'Elanoizan', 'Wave Mother', 'Paradise Walk', 'Euphoria', 'Vier ½', 'Good Life', 'November', 'KD', "6 May '72 - Part 1", "6 May '72 - Part 2", "6 May '72 - Part 3", 'ISI', 'Seeland', "Leb' wohl", 'Hero']
const boxTracks = Array.from({ length: 39 }, (_, i) => ({ id: `b${i}`, uri: `spotify:track:b${i}`, name: boxNames[i] ?? `Track ${i + 1}`, track_number: i + 1, disc_number: 1, duration_ms: 300_000, artists: neu }))
const client = {
  connected: true,
  // As Spotify answered a search for the band's albums: the debut first, the box set further down.
  searchAlbums: async () => [debut, box],
  searchTracks: async () => [],
  album: async (id: string) => (id === '3nox' ? debut : box),
  albumTracks: async (id: string) => (id === '3nox' ? debutTracks : boxTracks),
}

async function lookUp(usualMinutes?: number) {
  const { verifyRecording } = await import('./verify')
  const { Repo, memoryStore } = await import('../store/repo')
  const repo = new Repo(memoryStore())
  await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'not-found', checkedWith: 22 } as never)
  if (usualMinutes) await repo.programmes.put({ id: 'p', sections: [{ items: [{ id: 'i', recordingId: 'r', workId: 'w', proposed: p, usualMinutes }] }] } as never)
  return verifyRecording(repo, client as never, 'r', p, 'now')
}

describe('NEU!, the 1972 debut, among two albums titled "NEU!"', () => {
  it('takes the one nearer the curator’s length, not the fuller box set', async () => {
    const out = await lookUp(45)
    expect(out.recording.spotify?.albumId).toBe('3nox')
    expect(out.recording.spotify?.trackIds).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5'])
  })

  it('with no length from the curator, takes one disc’s worth over a box set', async () => {
    const out = await lookUp()
    expect(out.recording.spotify?.albumId).toBe('3nox')
  })
})

describe('never a box set (28 December 2026)', () => {
  const only = (album: typeof box, tracks: typeof boxTracks) => ({ ...client, searchAlbums: async () => [album], album: async () => album, albumTracks: async () => tracks })
  async function lookUpWith(c: object, proposed = p) {
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'not-found', checkedWith: 22 } as never)
    return verifyRecording(repo, c as never, 'r', proposed, 'now')
  }

  it('is not taken even as the only album of the title: past a disc’s worth, it is not the record', async () => {
    const out = await lookUpWith(only(box, boxTracks))
    expect(out.recording.spotify?.albumId).toBeUndefined()
  })

  it('is not taken when billed as one, however short', async () => {
    const billed = { ...box, id: 'bx', name: 'NEU! (Vinyl Box Set)', total_tracks: 6 }
    const out = await lookUpWith(only(billed, debutTracks))
    expect(out.recording.spotify?.albumId).toBeUndefined()
  })

  it('still takes the album when it is the only one', async () => {
    const out = await lookUpWith(only(debut as never, debutTracks))
    expect(out.recording.spotify?.albumId).toBe('3nox')
  })
})
