import { readJson, writeJson } from '../../shared/storage'

/**
 * The two rooms of The Long Listen (LONG_LISTEN_ROADMAP.md, "The side room"): the orchestral
 * journal, and the side room beside it — film scores that stand as music, post-minimal and
 * ambient music, electronics close to classical. One app, the same screens, two journeys.
 *
 * Each room is a store of its own (its own IndexedDB database), so nothing of one can reach the
 * other by accident: its weeks count from its own first, its taste is its own, its drafts and
 * places are kept under its own keys. What is shared is the device's: the key, Spotify, Notion's
 * token, the theme. The one-way wall between the two curators is drawn in curation/otherRoom.ts.
 */
export type Room = 'journal' | 'side'
export const ROOMS: readonly Room[] = ['journal', 'side']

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
export function roomPreferences<P extends { pairs: boolean; recordingEra: string; includeConcertos: boolean }>(p: P, room: Room): P {
  return room === 'side' ? { ...p, pairs: false, recordingEra: 'any', includeConcertos: true } : p
}

/** The examples a room's boxes give, in that room's music: the side room names no symphonist. */
export const ROOM_EXAMPLES = {
  journal: {
    wish: 'more Sibelius · the orchestra in Latin America',
    wishShort: 'more Sibelius · no opera',
    wishNotebook: 'More Sibelius · something I can listen to while cooking · the orchestra in Latin America',
    mood: 'What are you in the mood for? (optional) · something quieter · Sibelius · a concerto I don’t know',
  },
  side: {
    wish: 'more Jóhannsson · scores that stand on their own',
    wishShort: 'more Jóhannsson · less piano',
    wishNotebook: 'More Jóhannsson · something I can listen to while cooking · scores that stand on their own',
    mood: 'What are you in the mood for? (optional) · something slower · Hildur Guðnadóttir · a score I don’t know',
  },
} as const satisfies Record<Room, Record<string, string>>

export const ROOM_LABEL: Record<Room, string> = { journal: 'Main hall', side: 'Side room' }

/** The room the app opened in: the one last chosen on this device. */
export function savedRoom(): Room {
  return readJson<unknown>(ROOM_KEY, 'journal') === 'side' ? 'side' : 'journal'
}

let current: Room = savedRoom()

/** The room the app is in now. Read when a key is named, so every draft and place lands in its room. */
export function currentRoom(): Room {
  return current
}

/** Into a room: remembered on the device, and every key named after this is that room's. */
export function enterRoom(room: Room): void {
  current = room
  writeJson(ROOM_KEY, room)
}

export function otherRoom(room: Room): Room {
  return room === 'side' ? 'journal' : 'side'
}

/** The IndexedDB database a room's journey lives in. The journal keeps the name it always had. */
export function databaseOf(room: Room): string {
  return room === 'side' ? 'long-listen-side' : 'long-listen'
}

/**
 * A device key in a room: the journal's keys are spelled as they always were ("long-listen:kept:…"),
 * the side room's carry the room ("long-listen:side:kept:…") — so a draft typed in one room is never
 * shown, or sent, in the other.
 */
export function keyIn(room: Room, key: string): string {
  if (room === 'journal' || !key.startsWith('long-listen:')) return key
  return `long-listen:side:${key.slice('long-listen:'.length)}`
}

/** `keyIn` for the room the app is in now. */
export function roomKey(key: string): string {
  return keyIn(current, key)
}
