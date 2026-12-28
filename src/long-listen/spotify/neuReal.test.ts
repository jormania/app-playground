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

describe('another record of the same name (28 December 2026)', () => {
  // As Spotify lists NEU!'s albums: "NEU! '86" (13 tracks, 44½ minutes) played for the 1972 debut under matcher 23.
  it('is never "NEU!" when its title closes on a number', async () => {
    const { matchAlbum } = await import('./match')
    const probe = (name: string) => ({ id: '', uri: '', name: '', artists: neu, album: { id: 'x', name, artists: neu } })
    expect(matchAlbum(probe("NEU! '86") as never, p)).toBe('none')
    expect(matchAlbum(probe('NEU! 2') as never, p)).toBe('none')
    expect(matchAlbum(probe('NEU! 75') as never, p)).toBe('none')
    expect(matchAlbum(probe('NEU!') as never, p)).toBe('strong')
  })

  it('keeps a year in brackets or after a dash as billing, and a number the curator gave', async () => {
    const { matchAlbum } = await import('./match')
    const probe = (name: string, artists = neu) => ({ id: '', uri: '', name: '', artists, album: { id: 'x', name, artists } })
    expect(matchAlbum(probe('NEU! (2001 Remaster)') as never, p)).not.toBe('none')
    expect(matchAlbum(probe('NEU! - 2001 Remaster') as never, p)).not.toBe('none')
    expect(matchAlbum(probe('NEU! 2') as never, { ...p, work: 'NEU! 2', album: 'NEU! 2' })).toBe('strong')
    const eno = [{ name: 'Brian Eno' }]
    const airports = { composer: 'Brian Eno', work: 'Ambient 1: Music for Airports', ensemble: 'Brian Eno', soloists: [], album: 'Ambient 1: Music for Airports' }
    expect(matchAlbum(probe('Ambient 1: Music For Airports', eno) as never, airports)).toBe('strong')
    const reich = [{ name: 'Steve Reich' }]
    const eighteen = { composer: 'Steve Reich', work: 'Music for 18 Musicians', ensemble: 'Steve Reich and Musicians', soloists: [], album: 'Music for 18 Musicians' }
    expect(matchAlbum(probe('Music for 18 Musicians', reich) as never, eighteen)).not.toBe('none')
  })
})

describe('NEU! with NEU! \'86 beside it (28 December 2026)', () => {
  it('takes the debut, not \'86, though both run about forty-five minutes', async () => {
    const e86 = { id: '5RBz', name: "NEU! '86", album_type: 'album', total_tracks: 13, uri: 'spotify:album:5RBz', artists: neu }
    const e86Tracks = boxTracks.slice(0, 13).map((t, i) => ({ ...t, id: `e${i}`, duration_ms: [33826, 305946, 194226, 313626, 330093, 151466, 292786, 311306, 237666, 61333, 221573, 102933, 115120][i] }))
    const c = { ...client, searchAlbums: async () => [e86, debut, box], album: async (id: string) => ({ '5RBz': e86, '3nox': debut, '7m6S': box } as Record<string, unknown>)[id], albumTracks: async (id: string) => ({ '5RBz': e86Tracks, '3nox': debutTracks, '7m6S': boxTracks } as Record<string, unknown>)[id] }
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'verified', checkedWith: 23, spotify: { albumId: '5RBz', trackIds: e86Tracks.map((t) => t.id) } } as never)
    await repo.programmes.put({ id: 'p', sections: [{ items: [{ id: 'i', recordingId: 'r', workId: 'w', proposed: p, usualMinutes: 45 }] }] } as never)
    const out = await verifyRecording(repo, c as never, 'r', p, 'now')
    expect(out.recording.spotify?.albumId).toBe('3nox')
  })
})

describe('the curator’s year, between equals (28 December 2026)', () => {
  it('takes the album released nearer the year the curator gave, before the length', async () => {
    const a = { ...debut, id: 'a', release_date: '2010-03-01' }
    const b = { ...debut, id: 'b', release_date: '1972-01-01' }
    const c = { ...client, searchAlbums: async () => [a, b], album: async (id: string) => (id === 'a' ? a : b), albumTracks: async (id: string) => debutTracks.map((t) => ({ ...t, id: `${id}${t.id}` })) }
    const { verifyRecording } = await import('./verify')
    const { Repo, memoryStore } = await import('../store/repo')
    const repo = new Repo(memoryStore())
    await repo.recordings.put({ id: 'r', workId: 'w', soloistIds: [], character: [], verification: 'not-found', checkedWith: 23 } as never)
    const out = await verifyRecording(repo, c as never, 'r', p, 'now')
    expect(out.recording.spotify?.albumId).toBe('b')
  })
})

describe('bonus tracks are not another record (28 December 2026)', () => {
  it('takes "Nova + 4 (Extended Version)" for Nova, and still refuses "NEU! \'86"', async () => {
    const { matchAlbum } = await import('./match')
    const hirose = [{ name: 'Yutaka Hirose' }]
    const nova = { composer: 'Yutaka Hirose', work: 'Nova', ensemble: 'Yutaka Hirose', soloists: [], album: 'Nova' }
    const probe = (name: string, artists = hirose) => ({ id: '', uri: '', name: '', artists, album: { id: 'x', name, artists } })
    expect(matchAlbum(probe('Nova + 4 (Extended Version)') as never, nova)).not.toBe('none')
    expect(matchAlbum(probe("NEU! '86", neu) as never, p)).toBe('none')
  })
})
