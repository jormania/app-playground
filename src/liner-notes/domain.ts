/** What Liner Notes keeps: albums as they are on the player, and what is still to be done to them. */

export const CATEGORIES = ['Album', 'OST', 'Classical'] as const
export type Category = (typeof CATEGORIES)[number]

export interface Track {
  /** Inside the album's folder, "Disc 1/03 - Name.mp3". */
  file: string
  disc: number
  no: number | null
  title: string
  secs: number
  codec: 'mp3' | 'flac'
  /** Average for a variable file. */
  kbps: number
  vbr: boolean
  hz: number
  /** FLAC only: MP3 has no bit depth. */
  bits: number | null
  bytes: number
  /** The length its own header promises, when the file stops well before it: cut off. */
  cutFrom?: number
}

/** What a check can find wrong with an album (lib/checks.ts). */
export const TROUBLES = ['low', 'missing', 'cut', 'short', 'mixed', 'tags', 'cover', 'twice'] as const
export type Trouble = (typeof TROUBLES)[number]

/** What changed here and Notion hasn't been told. Facts come from a reading; the note and what is marked fine, from you. */
export interface Unsent { facts?: true; note?: true; cover?: true }

export interface Album {
  id: string
  /** "Album/Artist/Year - Title": where it is on the player, and what ties it to its Notion row. */
  folder: string
  category: Category
  artist: string
  title: string
  year: string
  genre: string
  tracks: Track[]
  /** Track numbers that should be there and aren't, "7" or "2-07". */
  missing: string[]
  /** What the tags say that would make a player show it wrong; empty when they agree. */
  tagTrouble: string[]
  hasCover: boolean
  /** Everything in its folder, covers and booklets included. */
  bytes: number
  /** Day it was first seen on the player, and the last reading that found it. */
  firstSeen: string
  lastSeen: string
  /** Day a reading no longer found it. Its row is kept. */
  gone: string | null
  note: string
  /** Troubles you have looked at and are happy with. */
  fine: Trouble[]
  notionId?: string
  unsent?: Unsent
  /** Forgotten here, its Notion row still to be put in the trash. */
  dropped?: true
}

export const KINDS = ['add', 'replace', 'fill', 'remove', 'tags', 'ask'] as const
export type Kind = (typeof KINDS)[number]
/** `looking`: the files are still to be found. `ready`: nothing more is needed to do it. */
export type TodoState = 'looking' | 'ready' | 'done'

export interface Todo {
  id: string
  kind: Kind
  state: TodoState
  artist: string
  title: string
  year: string
  category: Category | ''
  /** The album's folder on the player, when it is about one that is there. */
  folder: string
  /** Where the new files are, inside the music folder. */
  source: string
  /** Yours: which tracks, which edition, what to look for. */
  detail: string
  /** What was there when it was asked for, so a later reading can tell that it is better now. */
  was: string
  added: string
  doneOn: string | null
  /** How it ended: "Now FLAC 24/96". */
  result: string
  notionId?: string
  unsent?: true
  /** Deleted here, its Notion row still to be put in the trash. */
  dropped?: true
}

export interface Reading {
  at: string
  bytes: number
  added: string[]
  changed: { folder: string; what: string }[]
  gone: string[]
  unreadable: string[]
}

export interface Library {
  albums: Album[]
  todos: Todo[]
  /** The last one made on this device. */
  reading: Reading | null
  /** The last one Notion knows of, when that was made on another. */
  elsewhere?: { at: string; bytes: number }
  /** The `RULES` the last reading was judged by. */
  rules?: number
}
export const EMPTY: Library = { albums: [], todos: [], reading: null }
