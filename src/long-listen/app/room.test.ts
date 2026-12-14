// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { checkBackup, Repo, memoryStore } from '../store/repo'
import { databaseOf, enterRoom, keyIn, roomKey, savedRoom } from './room'
import { SIDE_VOICE, VOICE, curatorBody, inSideRoom, dropTooLong, SIDE_MAX_MINUTES } from '../curator/curator'
import { albumAgrees, albumQueries, matchAlbum } from '../spotify/match'

beforeEach(() => { localStorage.clear(); enterRoom('journal') })

describe('the rooms', () => {
  it('keep their journeys in databases of their own, the journal under the name it always had', () => {
    expect(databaseOf('journal')).toBe('long-listen')
    expect(databaseOf('side')).toBe('long-listen-side')
  })

  it('name every device key in the room, the journal’s spelled as before', () => {
    expect(keyIn('journal', 'long-listen:kept:sitting-request')).toBe('long-listen:kept:sitting-request')
    expect(keyIn('side', 'long-listen:kept:sitting-request')).toBe('long-listen:side:kept:sitting-request')
    enterRoom('side')
    expect(roomKey('long-listen:trail')).toBe('long-listen:side:trail')
    // Remembered on the device: the app opens in the room last chosen.
    expect(savedRoom()).toBe('side')
    enterRoom('journal')
    expect(roomKey('long-listen:trail')).toBe('long-listen:trail')
  })

  it('restore a backup only into the room it was saved from', async () => {
    const repo = new Repo(memoryStore())
    await repo.ensureMeta('2026-12-11T00:00:00Z')
    const sideBackup = await repo.exportAll('side')
    const journalBackup = await repo.exportAll()
    expect(sideBackup.room).toBe('side')
    expect('room' in journalBackup).toBe(false)
    expect(checkBackup(sideBackup, 'journal')).toMatch(/side room’s/)
    expect(checkBackup(journalBackup, 'side')).toMatch(/main hall’s/)
    expect(checkBackup(sideBackup, 'side')).toBeNull()
    expect(checkBackup(journalBackup)).toBeNull()
  })
})

describe('the side room’s curator', () => {
  it('is the same job under the side room’s brief, everything after the voice shared', () => {
    type Body = { system: { type: string; text: string }[]; output_config: unknown }
    const body = curatorBody('programme', 'context') as unknown as Body
    const side = inSideRoom(body)
    expect(side.system[0].text.startsWith(SIDE_VOICE)).toBe(true)
    expect(side.system[0].text.slice(SIDE_VOICE.length)).toBe(body.system[0].text.slice(VOICE.length))
    // The journal's request is untouched.
    expect(body.system[0].text.startsWith(VOICE)).toBe(true)
    expect(side.output_config).toEqual(body.output_config)
  })

  it('draws the border by the work and names no work to follow', () => {
    expect(SIDE_VOICE).toMatch(/Decide by the work, never by the composer/)
    expect(SIDE_VOICE).toMatch(/Write about the music, not the film/)
    expect(VOICE).toMatch(/belongs to the listener's side room, not here/)
    // The calibration list is for testing only (LONG_LISTEN_ROADMAP.md): none of it is in the brief.
    for (const name of ['Arrival', 'Chernobyl', 'Music for Airports', 'Sleep', 'Frahm', 'Eno', 'Richter']) expect(SIDE_VOICE).not.toContain(name)
  })
})

describe('the album as the work', () => {
  const p = { composer: 'Jóhann Jóhannsson', work: 'Arrival', album: 'Arrival', ensemble: 'Jóhann Jóhannsson', soloists: [] }
  const track = (album: string, artists: string[]) => ({ id: 't', name: 'On the Nature of Daylight', uri: 'u', artists: artists.map((name) => ({ name })), album: { id: 'a', name: album } })

  it('agrees on the title, billing words aside', () => {
    expect(albumAgrees('Arrival', 'Arrival (Original Motion Picture Soundtrack)')).toBe('strong')
    expect(albumAgrees('Spaces', 'Spaces')).toBe('strong')
    expect(albumAgrees('Arrival', 'Arrival: Live at the Barbican')).toBe('probable')
    expect(albumAgrees('Arrival', 'Sicario')).toBe('none')
  })

  it('is strong with the composer credited, held for the listener when another artist plays it', () => {
    expect(matchAlbum(track('Arrival (Original Motion Picture Soundtrack)', ['Jóhann Jóhannsson']), p)).toBe('strong')
    expect(matchAlbum(track('Arrival', ['Someone Else']), p)).toBe('none')
    expect(matchAlbum(track('Arrival', ['Someone Else']), { ...p, ensemble: 'Someone Else' })).toBe('probable')
    expect(matchAlbum(track('Arrival', ['Jóhann Jóhannsson']), { ...p, album: undefined })).toBe('none')
  })

  it('searches for the composer and the album', () => {
    expect(albumQueries(p)[0]).toBe('johannsson arrival')
    expect(albumQueries({ ...p, album: 'Arrival (Original Motion Picture Soundtrack)' })[0]).toBe('johannsson arrival')
  })

  it('reads through the billing of soundtracks and reissues, and never takes another artist’s album of the same name', () => {
    // As Spotify bills them, from the side room's calibration list.
    expect(albumAgrees('Arrival (Original Motion Picture Soundtrack)', 'Arrival')).toBe('strong')
    expect(albumAgrees('Chernobyl', 'Chernobyl (Music from the Original TV Series)')).toBe('strong')
    expect(albumAgrees('Ambient 1: Music for Airports', 'Ambient 1: Music For Airports (Remastered 2004)')).toBe('strong')
    expect(albumAgrees('The Blue Notebooks', 'The Blue Notebooks (15 Years)')).toBe('probable')
    expect(albumAgrees('Spaces', 'Spaces (Deluxe Edition) [Bonus Track Version]')).toBe('strong')
    expect(albumAgrees('Music for Airports', 'Ambient 1: Music For Airports')).toBe('probable')
    expect(albumAgrees('re:member', 're:member')).toBe('strong')
    expect(albumAgrees('Sleep', 'Sleep: Tranquility Base')).toBe('probable')
    // ABBA's Arrival is not Jóhannsson's: the composer, or a player the curator named, must be credited.
    expect(matchAlbum(track('Arrival', ['ABBA']), p)).toBe('none')
    // A score billed to its composer on the album, to the orchestra on the track.
    const scored = { ...track('Arrival', ['Budapest Art Orchestra']), album: { id: 'a', name: 'Arrival', artists: [{ name: 'Jóhann Jóhannsson' }] } }
    expect(matchAlbum(scored, { ...p, ensemble: undefined })).toBe('strong')
    // A composer playing their own album, named among the soloists.
    expect(matchAlbum(track('Spaces', ['Nils Frahm']), { composer: 'Nils Frahm', work: 'Spaces', album: 'Spaces', soloists: [{ name: 'Nils Frahm', instrument: 'piano' }] })).toBe('strong')
  })
})

describe('what the side room has no use for', () => {
  it('holds pairs, recording era and concertos still in the side room, and leaves the main hall’s as set', async () => {
    const { roomPreferences } = await import('./room')
    const p = { pairs: true, recordingEra: 'period-practice', includeConcertos: false, depth: 'full' }
    expect(roomPreferences(p, 'journal')).toBe(p)
    expect(roomPreferences(p, 'side')).toEqual({ pairs: false, recordingEra: 'any', includeConcertos: true, depth: 'full' })
  })

  it('never tells the side curator those settings, nor a concert or two-ways shape', async () => {
    const { curatorIn } = await import('../curation/otherRoom')
    const seen: Record<string, unknown>[] = []
    const c = curatorIn('side', { call: async <T,>(_op: string, payload: unknown) => { seen.push(payload as Record<string, unknown>); return {} as T } })
    await c.call('programme', { context: { preferences: { pairs: true, recordingEra: 'historic-welcome', includeConcertos: false } }, sitting: { shape: 'concert', minutes: 60 } })
    expect(seen[0]).toMatchObject({ line: 'side', context: { preferences: { pairs: false, recordingEra: 'any', includeConcertos: true } }, sitting: { shape: 'free', minutes: 60 } })
    await c.call('programme', { sitting: { shape: 'young-old' } })
    expect(seen[1]).toMatchObject({ sitting: { shape: 'young-old' } })
  })

  it('offers the side room’s evenings no concert and no work two ways', async () => {
    const { sittingShapesFor, SITTING_SHAPES } = await import('../domain/sittings')
    expect(sittingShapesFor(false)).toBe(SITTING_SHAPES)
    expect(sittingShapesFor(true).map((x) => x.shape)).toEqual(['free', 'one-work', 'young-old'])
  })
})

describe('a word on a heard work, in the side room', () => {
  it('offers the side room’s own phrases and no “Too difficult”, and the main hall its own', async () => {
    const { QUICK_PHRASES, SIDE_QUICK_PHRASES, quickPhrasesIn, reactionsIn } = await import('../components/FeedbackPanel')
    expect(quickPhrasesIn('journal')).toBe(QUICK_PHRASES)
    expect(quickPhrasesIn('side')).toBe(SIDE_QUICK_PHRASES)
    expect(SIDE_QUICK_PHRASES).not.toContain('the brass')
    expect(reactionsIn('journal').map((r) => r.value)).toContain('too-difficult')
    expect(reactionsIn('side').map((r) => r.value)).not.toContain('too-difficult')
  })

  it('asks about an album as one thing, and a work as its recording or itself', async () => {
    const { workTargets } = await import('../components/FeedbackPanel')
    const work = { workId: 'w', recordingId: 'r', proposed: { composer: 'C', work: 'W', soloists: [] } }
    expect(workTargets(work, 'r').map((x) => x.label)).toEqual(['This recording', 'The work itself'])
    expect(workTargets({ ...work, proposed: { ...work.proposed, album: 'Spaces' } }, 'r')).toEqual([{ type: 'recording', id: 'r', label: 'This album' }])
  })

  it('tells the side curator how to write about an album, its tracks and a composer who plays', () => {
    expect(SIDE_VOICE).toMatch(/An album or a score is the work/)
    expect(SIDE_VOICE).toMatch(/tracks or cues, not movements/)
    expect(SIDE_VOICE).toMatch(/composer is often the performer/)
    expect(VOICE).not.toMatch(/tracks or cues/)
  })
})

describe('a side-room work longer than an hour', () => {
  it('is ruled out in the side brief, and only there', () => {
    expect(SIDE_VOICE).toMatch(/No work here runs longer than sixty minutes/)
    expect(SIDE_VOICE).toMatch(/never offered whole or cut short without a word/)
    expect(VOICE).not.toMatch(/sixty minutes/)
  })

  // 14 December 2026: Richter's Sleep, all eight hours, came in a side-room week.
  it('is left out of the curator’s answer, with any section it leaves empty', () => {
    const item = (work: string, minutes?: number) => ({ composer: 'C', work, minutes })
    const value = { title: 'T', sections: [
      { role: 'start', heading: 'I', items: [item('Felt', 51), item('Sleep', 504)] },
      { role: 'then', heading: 'II', items: [item('Sleep (From Within)', 61)] },
      { role: 'contrast', heading: 'III', items: [item('Substrata', 60), item('Unknown')] },
    ] }
    const kept = dropTooLong(value, SIDE_MAX_MINUTES)
    expect(kept.sections.map((s: { heading: string }) => s.heading)).toEqual(['I', 'III'])
    expect(kept.sections.flatMap((s: { items: { work: string }[] }) => s.items.map((i) => i.work))).toEqual(['Felt', 'Substrata', 'Unknown'])
  })
})
