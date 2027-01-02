/** What End Credits keeps: titles, and the times you watched them. Notion has all of it; what is on the device is a working copy. */
export type Kind = 'film' | 'series'
/** An episode the diary doesn't have: you did see it, or you skipped it. */
export type Mark = 'seen' | 'skipped'

/** What you say of a title. Nothing that is read anywhere ever writes here. */
export interface Mine { says?: 'dropped' | 'watching'; note?: string; /** By episode, "1x4". */ marks?: Record<string, Mark> }
/** Begun and stopped, by Trakt's word. */
export interface Left { percent: number; at: string; season?: number; episode?: number }
/** What Stremio said of it when it was last asked. Only ever one date; `lib/caught.ts` tells from two readings what was watched between them. */
export interface OnStremio {
  /** The day it was asked. */ on: string
  /** In your library there, and not only something you once played. */ library: boolean
  added?: string
  last?: string
  percent?: number
  /** The episode it stands at, "1x4". */ at?: string
  /** Seen whole, by its own count or your mark there. */ watched?: boolean
  /** Series: how many episodes are ticked there. */ ticked?: number
  /** Those of the latest season, by number: see `ticksOf`. */ ticks?: string
  /** How many times it, or an episode of it, was played to the end. */ plays?: number
  /** It stands in Stremio's own *Continue watching*. */ resume?: boolean
  /** A film that was played to the end there, and not only marked: then `last` is when. */ through?: boolean
}
/** What Stremio's open catalogue, the one its own pages are made of, says of a title (`lib/details.ts`). */
export interface Details {
  /** The day it was asked. */ on: string
  genres?: string[]
  countries?: string[]
  /** The leads first, then the best known. */ cast?: string[]
  /** Who directed it: of films alone. */ by?: string[]
  /** Who wrote it, or thought the series up. */ writers?: string[]
  /** Series: how many episodes of each season have been broadcast, season 1 first. */ seasons?: number[]
  /** Series: the day each season began, in step with `seasons`. */ began?: string[]
  /** The last episode that came out, and its day. */ latest?: { key: string; day: string }
  /** The next episode that is announced, and its day. */ next?: { key: string; day: string }
  /** Those announced after it, in order: often the whole season. */ later?: { key: string; day: string }[]
  /** Series: more may come. */ running?: true
}
export interface Title {
  id: string
  imdb?: string
  kind: Kind
  title: string
  year?: number
  /** Episodes that have been broadcast, by Trakt. */ aired?: number
  /** A film's running time, or an episode's. */ minutes?: number
  poster?: string
  /** Notion has its poster. */ cover?: true
  left?: Left
  stremio?: OnStremio
  details?: Details
  mine: Mine
  notionId?: string
  /** What Notion doesn't have yet. */ unsent?: { facts?: true; mine?: true }
  /** Waiting to be taken out of Notion. */ gone?: true
}
/** One time you watched one thing. */
export interface Viewing {
  id: string
  title: string
  /** A moment, or only a day where no more is known. */ at: string
  season?: number
  episode?: number
  name?: string
  /** A cinema, a friend's sofa. */ where?: string
  /** `app`: not noted anywhere, and filled in because what comes before and after it was (`lib/infer.ts`). */ by: 'trakt' | 'hand' | 'stremio' | 'app'
  /** That day, or one of the few before it; for one the app filled in, the day of the next one you watched. */ about?: true
  /** Trakt's own numbers for it: several where one viewing was noted twice. */ trakt?: number[]
  /** The episode Trakt took it for, where the app put that right. */ was?: string
  /** You said that it is right as it was noted. */ sure?: true
  /** The day it first came out, as far as the catalogue knows. */ released?: string
  /** You said it doesn't count. It stays, so that the next export doesn't bring it back. */ out?: true
  notionId?: string
  unsent?: true
  gone?: true
}
export interface Library { titles: Title[]; viewings: Viewing[] }
export const EMPTY: Library = { titles: [], viewings: [] }
/** Without the keys that hold nothing, so that two of the same look the same. */
export const clean = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T
