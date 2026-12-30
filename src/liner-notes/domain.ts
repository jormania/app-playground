/** What Liner Notes keeps: albums as they are on the player, and what is still to be done to them. */

/** The player's top folders. VA (29 December 2026) is Various Artists: compilations, filed by their own title as a soundtrack is. */
export const CATEGORIES = ['Album', 'OST', 'Classical', 'VA'] as const
export const VARIOUS = 'Various Artists'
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
  /** LAME's own setting for a variable file, 0 the best to 9: says more than an average, which quiet music keeps low. */
  v?: number
  /** The length its own header promises, when the file stops well before it: cut off. */
  cutFrom?: number
}

/** What a check can find wrong with an album (lib/checks.ts). */
export const TROUBLES = ['low', 'missing', 'unread', 'cut', 'short', 'mixed', 'tags', 'cover', 'picture', 'twice'] as const
export type Trouble = (typeof TROUBLES)[number]

/** What changed here and Notion hasn't been told. Facts come from a reading; the note and what is marked fine, from you. */
export interface Unsent { facts?: true; note?: true; cover?: true }

/** An album's track list as Deezer has it, or MusicBrainz. Kept whole, so what is missing is worked out afresh after every reading. */
export interface Published {
  /** Day it was asked for. */
  on: string
  /** The release's id there; empty when none could be matched for sure, and then nothing is claimed. */
  id: string
  /** `secs` is 0 where they don't know. */
  tracks: { disc: number; no: number; title: string; secs: number }[]
}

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
  /** Files that are there and can't be read, inside the album's folder. */
  unread?: string[]
  published?: Published
  /** What the tags say that would make a player show it wrong; empty when they agree. */
  tagTrouble: string[]
  hasCover: boolean
  /** Why the player shows its default picture in place of the cover. Not set when it shows, or when that can't be told. */
  picture?: string
  /** Tags the player's own firmware trips over, in FLAC files only. Told with `tagTrouble`. */
  spills?: string[]
  /** Everything in its folder, covers and booklets included. */
  bytes: number
  /** Day it was first seen on the player, and the last reading that found it. */
  firstSeen: string
  lastSeen: string
  /** The day most of its files are from. For what was already there at the first reading it is the only sign of age. */
  filesFrom?: string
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

/** `aside`: it couldn't be done. `files`: not with these files, others are needed. `done`: by its own account, until a reading of the player shows it. */
export const HOWS = ['aside', 'files', 'done'] as const
export interface Said { how: (typeof HOWS)[number]; /** When, as an ISO time to the second. */ at: string; text: string }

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
  /** What the skill's script answered (lib/answers.ts). Until it is dealt with, the job isn't handed over again. */
  said?: Said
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

/** One reading that found something different, by name: albums come and go, and this stays readable. */
export interface PastReading { at: string; albums: number; bytes: number; /** The first one: everything was new. */ first?: true; added: string[]; changed: { name: string; what: string }[]; gone: string[]; done: string[] }

export interface Library {
  albums: Album[]
  todos: Todo[]
  /** The last one made on this device. */
  reading: Reading | null
  /** The last one Notion knows of, when that was made on another. */
  elsewhere?: { at: string; bytes: number }
  /** The `RULES` the last reading was judged by. */
  rules?: number
  /** Earlier readings, the newest first. On this device only. */
  past?: PastReading[]
}
export const EMPTY: Library = { albums: [], todos: [], reading: null }
