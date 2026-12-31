/** What Marginalia knows. A book as the Kobo has it, what the app worked out about it, and what you said of it. */
import type { Said } from '../collection/checks'

export const TYPES = ['Fiction', 'Short stories', 'Poetry', 'Drama', 'Essays', 'Memoir & letters', 'Non-fiction', 'Manga & comics'] as const
export type Type = (typeof TYPES)[number]
/** Closed, so that ten spellings of one thing count as one. Notion's options can't hold a comma, so none does. */
export const GENRES = [
  'Literary', 'Science fiction', 'Fantasy', 'Horror & gothic', 'Crime & mystery', 'Thriller', 'Historical', 'Adventure', 'Romance', 'Humour', 'Myth & folklore', 'Young readers',
  'Philosophy', 'Psychology', 'History', 'Politics & society', 'Science', 'Nature', 'Religion & spirit', 'Biography', 'Travel', 'Arts & music', 'Language & books', 'Work & money', 'Body & health', 'Food', 'Technology',
] as const
export type Genre = (typeof GENRES)[number]
export const PERIODS = [
  { name: 'Antiquity', from: -Infinity, to: 499 }, { name: 'Middle Ages', from: 500, to: 1499 }, { name: '1500–1799', from: 1500, to: 1799 },
  { name: '19th century', from: 1800, to: 1899 }, { name: '1900–1945', from: 1900, to: 1945 }, { name: '1946–1999', from: 1946, to: 1999 }, { name: '2000 on', from: 2000, to: Infinity },
] as const
export type Period = (typeof PERIODS)[number]['name']
/** `dropped` is only ever yours: a Kobo knows no book you gave up on. */
export type Status = 'unread' | 'reading' | 'finished' | 'dropped'
export const VERDICTS = ['loved', 'liked', 'so-so'] as const
export type Verdict = (typeof VERDICTS)[number]

/** Where a year or a period comes from, the surest first. */
export type How = 'you' | 'author' | 'catalogue' | 'edition'
/** When a work was written. `year` alone where it is known, the period always. */
export interface When { period: Period; year?: number; how: How }
/** Where a chapter starts, as a part of the book (0 to 1). `file` is its file in the book, to find a bookmark by. */
export interface Chapter { title: string; at: number; file?: string }
/** What Open Library said of a book, on the day it was asked. Without a `key` it didn't know the book. */
export interface Asked { on: string; key?: string; /** It answered, and doesn't know the book. Without this or a key, it may only have failed to answer (before 2026-12-31). */ unknown?: true; /** The name the work itself goes by, where the book's is another: a translation. */ title?: string; year?: number; subjects?: string[]; pages?: number; /** What its readers give it, out of 5, and how many of them. */ rating?: number; raters?: number }

/** What can be wrong with a book (lib/checks.ts). */
export const TROUBLES = ['file', 'cover', 'title', 'author', 'series', 'twice', 'sort', 'year', 'language', 'about', 'shelf'] as const
export type Trouble = (typeof TROUBLES)[number]
/** What the skill is asked to put right in a book (lib/fixes.ts). `since`: the minute it was asked, or asked again: the job goes by it, so an answer to an earlier asking isn't taken for this one's. `done`: the day it was found to be right. */
export interface Fix { what: Trouble[]; note?: string; since: string; said?: Said; done?: string }

/** What you said. Never overwritten by a reading. */
export interface Mine { type?: Type; genres?: Genre[]; year?: number; verdict?: Verdict; note?: string; /** Read elsewhere, or given up. */ status?: 'finished' | 'dropped'; /** On your own next pile. */ next?: boolean; /** What was found wrong and is as it should be. */ fine?: Trouble[]; fix?: Fix }

export interface Told { type: string; genres: string; year: string; /** What needed a look. */ looks?: string }
export interface Book {
  id: string
  /** Kobo's own id: `file:///mnt/onboard/…` for a book you put there. */
  kobo: string
  title: string
  author: string
  series?: string
  seriesNo?: number
  publisher?: string
  language?: string
  isbn?: string
  about?: string
  /** How it begins: its first paragraph or two, out of the file. */
  begins?: string
  /** EPUB, PDF, CBZ… */
  format: string
  /** Calibre's own id of it, from the list Calibre leaves on the Kobo. On this device only, as the two below are. */
  uuid?: string
  /** Its file is there and won't open. */
  unread?: true
  /** What you said is fine, before that went to Notion with the rest of what you say (`mine.fine`). */
  fine?: string[]
  /** Counted in the file itself; comics have pages instead. */
  words?: number
  pages?: number
  status: 'unread' | 'reading' | 'finished'
  /** 0 to 100. */
  percent: number
  /** The chapter you are in. */
  chapter?: string
  chapters?: Chapter[]
  secsRead: number
  /** What the Kobo itself last said, which starts from nothing when a book is sent again. */
  secsKobo?: number
  added: string
  started?: string
  finished?: string
  lastRead?: string
  /** The moment you last had it open, while you are reading it: several can be read on one day. */
  lastAt?: string
  /** Calibre's tags and the book's own subjects, as they are. */
  tags: string[]
  /** The year in the file: often only this edition's. */
  editionYear?: number
  shelves: string[]
  asked?: Asked
  mine: Mine
  /** The day it was found missing from the Kobo. */
  gone: string | null
  hasCover: boolean
  /** The file's size, to know a new copy by. */
  bytes?: number
  /** On a device that isn't the one that read the Kobo: type, genres and period as Notion has them. */
  said?: { type?: Type; genres?: Genre[]; period?: Period; year?: number; looks?: Trouble[] }
  notionId?: string
  /** What the row in Notion was last given for these. Anything else standing there, you typed. */
  told?: Told
  /** What still has to go to Notion. `mine` is kept apart, so that a reading never writes over what was said on a phone. */
  unsent?: { facts?: true; mine?: true; cover?: true }
  /** Forgotten here; its row in Notion goes at the next sync. */
  dropped?: true
}
export interface Note {
  /** Kobo's BookmarkID. */
  id: string
  book: string
  /** The passage you marked. */
  text: string
  /** What you typed beside it on the Kobo. */
  said: string
  chapter?: string
  /** Where in the book, 0 to 1. */
  at?: number
  on: string
  /** Kept in the app only: a star, and a thought added later. */
  star?: boolean
  later?: string
  gone?: string
  notionId?: string
  unsent?: true
  /** You changed the star or the thought here, and it wasn't sent yet: until it is, the row in Notion doesn't decide them. */
  edited?: true
  dropped?: true
}
export type Happened = 'added' | 'back' | 'started' | 'moved' | 'finished' | 'again' | 'noted' | 'removed'
/** One thing that happened between two readings. The title is kept, so the line stays when the book is forgotten. */
export interface News { what: Happened; book: string; title: string; author: string; said: string; /** Seconds read, for a book that was read. */ secs?: number; /** Percent before and after, and the chapter you are in now. */ from?: number; to?: number; in?: string; /** How many passages were marked. */ n?: number }
/** A book you want and don't have. `found`: the day it turned up on the Kobo. */
export interface Want { id: string; title: string; author: string; why?: string; link?: string; year?: number; on: string; found?: string; notionId?: string; unsent?: true; dropped?: true }
/** What a device knew of each book: its state, percent, seconds read, and passages marked. */
export type Held = Record<string, [state: 'gone' | 'unread' | 'reading' | 'finished', percent: number, secs: number, marks: number]>
/** `since`: the last reading on an earlier day. */
export interface PastReading { at: string; since?: string; first?: true; books: number; notes: number; news: News[] }
export interface Library {
  version: 1
  books: Book[]
  notes: Note[]
  wants: Want[]
  /** The last reading, and what the Kobo calls itself. */
  reading: { at: string; device: string; since?: string } | null
  /** Newest first. */
  past: PastReading[]
  /** What another device last read, by its word in Notion. */
  elsewhere?: { at: string; since?: string }
  /** On a device that only has the Kobo's news from Notion: what it knew when that last changed. */
  held?: Held
  /** How much you'd like to read. */
  goal?: Goal
}
/** So many books a year, or hours a week. `n` 0: you took it back, which every device has to hear. `on`: when you said so; the latest word stands. */
export interface Goal { of: 'books' | 'hours'; n: number; on: string }
export const EMPTY: Library = { version: 1, books: [], notes: [], wants: [], reading: null, past: [] }
