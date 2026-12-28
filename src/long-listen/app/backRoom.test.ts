// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { checkBackup, Repo, memoryStore } from '../store/repo'
import { ROOMS, ROOM_LABEL, albumRoom, databaseOf, enterRoom, keyIn, neighboursOf, roomKey, roomPreferences, savedRoom } from './room'
import { BACK_MAX_MINUTES, BACK_VOICE, SIDE_VOICE, VOICE, curatorBody, dropTooLong, inBackRoom } from '../curator/curator'
import { curatorIn, roomsContext, type OtherRoomContext } from '../curation/otherRoom'
import { BACK_GLOSSARY_TERMS, GLOSSARY_TERMS, SIDE_GLOSSARY_TERMS, bakedDefinition, glossPieces } from '../domain/glossary'
import { allWords, filtersIn } from '../domain/dictionary'
import { albumOwnTracks, albumRank, makerCredited, matchAlbum } from '../spotify/match'
import { erasIn, eraOf } from '../domain/workKinds'
import { BACK_QUICK_PHRASES, quickPhrasesIn, reactionsIn } from '../components/FeedbackPanel'
import { sittingShapesFor } from '../domain/sittings'

beforeEach(() => { localStorage.clear(); enterRoom('journal') })

describe('the back room, a third room (26 December 2026)', () => {
  it('keeps its journey and its device keys apart from the other two', () => {
    expect(ROOMS).toEqual(['journal', 'side', 'back'])
    expect(databaseOf('back')).toBe('long-listen-back')
    expect(new Set(ROOMS.map(databaseOf)).size).toBe(3)
    expect(keyIn('back', 'long-listen:kept:sitting-request')).toBe('long-listen:back:kept:sitting-request')
    enterRoom('back')
    expect(roomKey('long-listen:trail')).toBe('long-listen:back:trail')
    expect(savedRoom()).toBe('back')
    expect(ROOM_LABEL.back).toBe('Back room')
    expect(albumRoom('back')).toBe(true)
  })

  it('restores a backup only into the room it came from', async () => {
    const repo = new Repo(memoryStore())
    await repo.ensureMeta('2026-12-26T00:00:00Z')
    const back = await repo.exportAll('back')
    expect(back.room).toBe('back')
    expect(checkBackup(back, 'back')).toBeNull()
    expect(checkBackup(back, 'journal')).toMatch(/back room’s/)
    expect(checkBackup(back, 'side')).toMatch(/back room’s/)
    expect(checkBackup(await repo.exportAll('side'), 'back')).toMatch(/side room’s/)
    expect(checkBackup(await repo.exportAll(), 'back')).toMatch(/main hall’s/)
  })
})

describe('the walls between the three rooms', () => {
  const ctx = (room: 'journal' | 'side' | 'back'): OtherRoomContext => ({
    room, programmed: [{ composer: room, work: `${room}'s work` }],
    ...(room === 'journal' ? { taste: [{ facet: 'f', subject: 's', statement: 'the main hall’s taste', stance: 'drawn-to' }] } : {}),
  })
  const get = async (r: 'journal' | 'side' | 'back') => ctx(r)

  it('sits the side room between the other two: the main hall and the back room never meet', () => {
    expect(neighboursOf('journal')).toEqual(['side'])
    expect(neighboursOf('side')).toEqual(['journal', 'back'])
    expect(neighboursOf('back')).toEqual(['side'])
  })

  it('tells the main hall the side room’s works alone, as it always was', async () => {
    const c = await roomsContext('journal', get)
    expect(c.otherRoom?.room).toBe('side')
    expect(c.backRoom).toBeUndefined()
    expect(JSON.stringify(c)).not.toContain("back's work")
  })

  it('tells the side room the main hall’s works and taste, and the back room’s works without any taste', async () => {
    const c = await roomsContext('side', get)
    expect(c.otherRoom).toMatchObject({ room: 'journal', taste: [{ statement: 'the main hall’s taste' }] })
    expect(c.backRoom).toEqual({ room: 'back', programmed: [{ composer: 'back', work: "back's work" }] })
  })

  it('tells the back room the side room’s works alone: never the main hall’s works or taste', async () => {
    const c = await roomsContext('back', get)
    expect(c.otherRoom).toEqual({ room: 'side', programmed: [{ composer: 'side', work: "side's work" }] })
    expect(c.backRoom).toBeUndefined()
    expect(JSON.stringify(c)).not.toMatch(/journal|main hall’s taste/)
  })
})

describe('the back room’s curator', () => {
  type Body = { system: { type: string; text: string }[]; output_config: unknown }

  it('is the same job under its own brief, everything after the voice shared', () => {
    const body = curatorBody('programme', 'context') as unknown as Body
    const back = inBackRoom(body)
    expect(back.system[0].text.startsWith(BACK_VOICE)).toBe(true)
    expect(back.system[0].text.slice(BACK_VOICE.length)).toBe(body.system[0].text.slice(VOICE.length))
    expect(body.system[0].text.startsWith(VOICE)).toBe(true)
  })

  it('is told the owner’s line: art over chart success, never rarity, and little traditional folk', () => {
    expect(BACK_VOICE).toMatch(/Pixies/)
    expect(BACK_VOICE).toMatch(/U2/)
    expect(BACK_VOICE).toMatch(/rarity/i)
    expect(BACK_VOICE).toMatch(/traditional American folk/i)
    // Its examples are the owner's own line, nothing more: no band is named as a model to follow.
    for (const name of ['Cocteau Twins', 'Kate Bush', 'Slowdive', 'Joy Division', 'Low']) expect(BACK_VOICE).not.toMatch(new RegExp(`\\b${name}\\b`))
    expect(BACK_VOICE).toMatch(/eighty minutes/)
    // Its border with the side room is drawn from both sides.
    expect(BACK_VOICE).toMatch(/side room/)
    expect(SIDE_VOICE).toMatch(/back room/)
  })

  it('leaves the main hall’s brief as it was: the orchestral curator is never told of bands', () => {
    expect(VOICE).not.toMatch(/back room|shoegaze|post-punk/i)
  })

  it('drops a record past eighty minutes: a double album is offered as one of its discs', () => {
    const value = { sections: [{ items: [{ minutes: 45 }, { minutes: 95 }] }, { items: [{ minutes: 120 }] }] }
    expect(BACK_MAX_MINUTES).toBe(80)
    expect(dropTooLong(value, BACK_MAX_MINUTES)).toEqual({ sections: [{ items: [{ minutes: 45 }] }] })
  })

  it('says it is the back room on every call, with voices always in and no concert or two-ways evening', async () => {
    const seen: Record<string, unknown>[] = []
    const c = curatorIn('back', { call: async <T,>(_op: string, payload: unknown) => { seen.push(payload as Record<string, unknown>); return {} as T } })
    await c.call('programme', { context: { preferences: { pairs: true, recordingEra: 'historic-welcome', includeConcertos: false, includeVoices: false } }, sitting: { shape: 'concert' } })
    expect(seen[0]).toMatchObject({ line: 'back', context: { preferences: { pairs: false, recordingEra: 'any', includeConcertos: true, includeVoices: true } }, sitting: { shape: 'free' } })
    expect(roomPreferences({ includeVoices: false, pairs: true, recordingEra: 'modern', includeConcertos: false }, 'side')).toEqual({ includeVoices: false, pairs: false, recordingEra: 'any', includeConcertos: true })
    expect(sittingShapesFor(true, true).find((x) => x.shape === 'one-work')?.label).toBe('one record whole')
  })
})

describe('the back room’s words', () => {
  it('defines every term on its list, in its own book', () => {
    for (const t of BACK_GLOSSARY_TERMS) expect(bakedDefinition(t, 'en', 'back'), t).toBeTruthy()
    const words = allWords('back')
    expect(words.every((w) => w.definition)).toBe(true)
    expect(filtersIn('back').map((f) => f.label)).toEqual(['Sound', 'Studio', 'Song', 'Scenes'])
    // A shared term reads the other book's one definition: reverb is the side room's, an ostinato the main hall's.
    expect(bakedDefinition('reverb', 'en', 'back')).toBe(bakedDefinition('reverb', 'en', 'side'))
    expect(bakedDefinition('ostinato', 'en', 'back')).toBe(bakedDefinition('ostinato', 'en', 'journal'))
    // A coda and a click track are said in the back room's own terms: a song, a band, never a movement or a film.
    expect(bakedDefinition('coda', 'en', 'back')).toMatch(/song/)
    expect(bakedDefinition('click track', 'en', 'back')).not.toMatch(/picture|film/)
  })

  it('underlines its words only in its own room', () => {
    const line = 'A shoegaze record with sonata form in its bones and a tape loop under it.'
    const marked = (room: 'journal' | 'side' | 'back') => glossPieces(line, undefined, room).filter((p) => typeof p !== 'string').map((p) => (p as { term: string }).term)
    expect(marked('back')).toEqual(['shoegaze', 'tape loop'])
    expect(marked('journal')).toEqual(['sonata form'])
    expect(marked('side')).toEqual(['tape loop'])
    expect(GLOSSARY_TERMS).not.toContain('shoegaze')
    expect(SIDE_GLOSSARY_TERMS).not.toContain('shoegaze')
  })

  it('leaves everyday words of a song alone', () => {
    for (const w of ['chorus', 'verse', 'bridge', 'hook', 'riff', 'single', 'feedback', 'indie']) expect(BACK_GLOSSARY_TERMS).not.toContain(w)
  })
})

describe('the back room’s records on Spotify', () => {
  const p = (composer: string, album: string) => ({ composer, work: album, album, soloists: [] })
  const track = (albumName: string, artists: string[]) => ({ id: 't', name: 'x', uri: 'u', artists: artists.map((name) => ({ name })), album: { id: 'a', name: albumName } })

  it('credits a band by its whole name, never by its last word', () => {
    expect(makerCredited('Low', [{ name: 'Low' }])).toBe(true)
    expect(makerCredited('Low', [{ name: 'Low Roar' }])).toBe(false)
    expect(makerCredited('The Sound', [{ name: 'Sound Tribe Sector 9' }])).toBe(false)
    expect(makerCredited('Cocteau Twins', [{ name: 'The Twins' }])).toBe(false)
    expect(makerCredited('The Cure', [{ name: 'Cure' }])).toBe(true)
    expect(makerCredited('Ennio Morricone', [{ name: 'Ennio Morricone' }])).toBe(true)
    // A person with another first initial is another person: Iván Fischer is not Ádám.
    expect(makerCredited('Iván Fischer', [{ name: 'Ádám Fischer' }])).toBe(false)
    expect(matchAlbum(track('Things We Lost in the Fire', ['Low Roar']), p('Low', 'Things We Lost in the Fire'))).toBe('none')
    expect(matchAlbum(track('Things We Lost in the Fire', ['Low']), p('Low', 'Things We Lost in the Fire'))).toBe('strong')
  })

  it('prefers the album as released to a remastered or deluxe edition of it', () => {
    const want = p('Slint', 'Spiderland')
    expect(albumRank(want, 'Spiderland', [{ name: 'Slint' }])).toBeLessThan(albumRank(want, 'Spiderland (Remastered)', [{ name: 'Slint' }]))
    // Asked for the edition by name, the edition is the album.
    expect(albumRank(p('Slint', 'Spiderland (Remastered)'), 'Spiderland (Remastered)', [{ name: 'Slint' }])).toBe(0)
  })

  it('keeps an edition’s own running order, and leaves out its demos, outtakes and bonus disc', () => {
    const t = (name: string, disc = 1) => ({ name, disc_number: disc })
    const edition = [t('Breadcrumb Trail'), t('Nosferatu Man'), t("Don, Aman"), t('Washer'), t('For Dinner...'), t('Good Morning, Captain'), t('Glenn - Spiderland Outtake'), t('Pam - Demo'), t('Nosferatu Man - Live', 2)]
    expect(albumOwnTracks(edition, 'Spiderland (Remastered)', 'Spiderland').map((x) => x.name)).toEqual(['Breadcrumb Trail', 'Nosferatu Man', "Don, Aman", 'Washer', 'For Dinner...', 'Good Morning, Captain'])
    // The album itself, or an edition asked for by name, is read whole.
    expect(albumOwnTracks(edition, 'Spiderland', 'Spiderland')).toHaveLength(edition.length)
    expect(albumOwnTracks(edition, 'Spiderland (Remastered)', 'Spiderland (Remastered)')).toHaveLength(edition.length)
  })
})

describe('the back room’s screens', () => {
  it('has its own one-tap words and no “Too difficult”', () => {
    expect(quickPhrasesIn('back')).toBe(BACK_QUICK_PHRASES)
    expect(BACK_QUICK_PHRASES).not.toContain('the brass')
    expect(reactionsIn('back').map((r) => r.value)).not.toContain('too-difficult')
  })

  it('files its records by the decade they came out in, from before punk to now', () => {
    expect(erasIn('back')[0][1]).toBe('Before 1975')
    expect(eraOf(1979, 'back')).toBe('1975–1979')
    expect(eraOf(1993, 'back')).toBe('1990s')
    expect(eraOf(1979, 'journal')).toBe('1945–1999')
  })
})

describe('the back room’s library', () => {
  it('files a band by the name on its sleeve, “The” aside, and the main hall by surname as ever', async () => {
    const { filingLetter } = await import('../domain/library')
    enterRoom('back')
    expect(['Joy Division', 'The Cure', 'Cocteau Twins'].map(filingLetter)).toEqual(['J', 'C', 'C'])
    enterRoom('journal')
    expect(filingLetter('Antonín Dvořák')).toBe('D')
  })
})

describe('the back room names a band whole', () => {
  it('never cuts a band to its last word, and the main hall keeps its surnames', async () => {
    const { displaySurname } = await import('../domain/identity')
    enterRoom('back')
    expect(['Cocteau Twins', 'Joy Division', 'The Cure', 'Kate Bush'].map(displaySurname)).toEqual(['Cocteau Twins', 'Joy Division', 'The Cure', 'Kate Bush'])
    enterRoom('journal')
    expect(displaySurname('Antonín Dvořák')).toBe('Dvořák')
  })
})

describe('the middle of the familiarity scale, held in the side and back rooms (28 December 2026)', () => {
  it('measures "well known" against each room’s own landmarks, and holds 3 as about half', () => {
    for (const brief of [SIDE_VOICE, BACK_VOICE]) {
      expect(brief).toMatch(/this music's own landmarks/)
      expect(brief).toMatch(/At 3, the middle, hold the balance as a count: in each programme about half the works are landmarks/)
      expect(brief).toMatch(/Your own wish to surprise never moves the week past the setting/)
    }
  })

  it('drops the side room’s pull away from the well known', () => {
    expect(SIDE_VOICE).not.toMatch(/the least of this music/)
    expect(SIDE_VOICE).not.toMatch(/where the listener wouldn't think to look/)
  })

  it('gives the back room its own words for the scale', () => {
    expect(BACK_VOICE).toMatch(/In this room the familiarity scale reads: 1 the records a sound is built on/)
    expect(BACK_VOICE).toMatch(/never a collector’s rarity/)
  })

  it('leaves the main hall’s brief as it was', () => {
    expect(VOICE).not.toMatch(/own landmarks/)
  })
})
