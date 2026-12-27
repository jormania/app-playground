import { readJson, writeJson } from '../../shared/storage'
import { nameWhole } from '../domain/identity'

/**
 * The rooms of The Long Listen (LONG_LISTEN_ROADMAP.md, "The side room"): the orchestral
 * journal, and the side room beside it — film scores that stand as music, post-minimal and
 * ambient music, electronics close to classical. One app, the same screens, two journeys.
 *
 * Each room is a store of its own (its own IndexedDB database), so nothing of one can reach the
 * other by accident: its weeks count from its own first, its taste is its own, its drafts and
 * places are kept under its own keys. What is shared is the device's: the key, Spotify, Notion's
 * token, the theme. The one-way wall between the two curators is drawn in curation/otherRoom.ts.
 */
export type Room = 'journal' | 'side' | 'back'
export const ROOMS: readonly Room[] = ['journal', 'side', 'back']

/**
 * The back room (26 December 2026, release eight): songs by bands and songwriters, art pop, slowcore,
 * post-punk, shoegaze and darkwave, their history and their influence now. Like the side room its work is
 * often a whole album, and it has no concerts (yet: the owner may come back to them). A room whose work may
 * be an album: the side room and the back room. Everything that holds for "not the orchestral hall" asks this.
 */
export const albumRoom = (room: Room): boolean => room !== 'journal'

export const ROOM_KEY = 'long-listen:room'

/**
 * The rooms as the listener sees them, on the switch: the main hall and the side room (the owner's call, 11
 * December 2026). Not "Journal": that is a tab of every room. In code the main hall stays `journal`, the name
 * its store and keys have always had.
 */
/**
 * What the side room has no use for, held still: one recording a work (an album or a score has its
 * own), no recording era or period practice, no concertos to rule out. Settings doesn't show them
 * there, and the side curator is never told them, whatever an old value says.
 */
export function roomPreferences<P extends { pairs: boolean; recordingEra: string; includeConcertos: boolean; includeVoices?: boolean }>(p: P, room: Room): P {
  if (room === 'journal') return p
  // The back room is songs: voices are its music, never a thing to switch off.
  return { ...p, pairs: false, recordingEra: 'any', includeConcertos: true, ...(room === 'back' ? { includeVoices: true } : {}) }
}

/** The examples a room's boxes give, in that room's music: the side room names no symphonist. */
export const ROOM_EXAMPLES = {
  journal: {
    wish: 'more Sibelius · the orchestra in Latin America',
    wishShort: 'more Sibelius · no opera',
    mood: 'What are you in the mood for? (optional) · something quieter · Sibelius · a concerto I don’t know',
  },
  side: {
    wish: 'more Jóhannsson · scores that stand on their own',
    wishShort: 'more Jóhannsson · less piano',
    mood: 'What are you in the mood for? (optional) · something slower · Hildur Guðnadóttir · a score I don’t know',
  },
  back: {
    wish: 'more of the Factory years · bands who took Krautrock somewhere',
    wishShort: 'more slowcore · fewer guitars',
    mood: 'What are you in the mood for? (optional) · something slower · Cocteau Twins · a band I don’t know',
  },
} as const satisfies Record<Room, Record<string, string>>

export const ROOM_LABEL: Record<Room, string> = { journal: 'Main hall', side: 'Side room', back: 'Back room' }
/** The room in a sentence: "in the side room". */
export const ROOM_NAME: Record<Room, string> = { journal: 'the main hall', side: 'the side room', back: 'the back room' }

/** The room the app opened in: the one last chosen on this device. */
export function savedRoom(): Room {
  const v = readJson<unknown>(ROOM_KEY, 'journal')
  return v === 'side' || v === 'back' ? v : 'journal'
}

let current: Room = savedRoom()
nameWhole(current === 'back')

/** The room the app is in now. Read when a key is named, so every draft and place lands in its room. */
export function currentRoom(): Room {
  return current
}

/** Into a room: remembered on the device, and every key named after this is that room's. */
export function enterRoom(room: Room): void {
  current = room
  nameWhole(room === 'back')
  writeJson(ROOM_KEY, room)
}

/**
 * The rooms a room's curator is told of (curation/otherRoom.ts), nearest first: the main hall and the side room
 * know each other as they always have; the side room and the back room share a border (an album with a voice, a
 * band's instrumental record), so each is told what the other has programmed. The main hall and the back room
 * never meet: no song is an orchestral work.
 */
export function neighboursOf(room: Room): Room[] {
  return room === 'journal' ? ['side'] : room === 'side' ? ['journal', 'back'] : ['side']
}

/** The IndexedDB database a room's journey lives in. The journal keeps the name it always had. */
export function databaseOf(room: Room): string {
  return room === 'journal' ? 'long-listen' : `long-listen-${room}`
}

/**
 * A device key in a room: the journal's keys are spelled as they always were ("long-listen:kept:…"),
 * the side room's carry the room ("long-listen:side:kept:…") — so a draft typed in one room is never
 * shown, or sent, in the other.
 */
export function keyIn(room: Room, key: string): string {
  if (room === 'journal' || !key.startsWith('long-listen:')) return key
  return `long-listen:${room}:${key.slice('long-listen:'.length)}`
}

/** `keyIn` for the room the app is in now. */
export function roomKey(key: string): string {
  return keyIn(current, key)
}
