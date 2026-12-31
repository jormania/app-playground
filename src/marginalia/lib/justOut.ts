/** What came out since you last looked, for the front page: new books by your authors, and new winners of the prizes. Each is said for a month from the day this device first heard of it, or until you put it away. */
import { PRIZES } from '../data/prizes'
import type { Library } from '../domain'
import type { Theirs } from './authors'
import { isNew } from './fresh'
import type { Idea } from './openLibrary'
import { haveIt, wantIt } from './wants'

const DAYS = 30
const recent = (since: string, today: string) => { const n = (Date.parse(today) - Date.parse(since)) / 86_400_000; return n >= 0 && n <= DAYS }
export const ideaKey = (i: Pick<Idea, 'key' | 'title' | 'author'>) => i.key || `${i.author} ${i.title}`
/** Asked again, a book keeps the day it was first heard of. */
export const sinceThen = (was: { on: string; of: Idea[] } | undefined, now: Idea[], on: string): Idea[] => now.map((i) => { const had = was?.of.find((o) => ideaKey(o) === ideaKey(i)); return { ...i, since: had ? had.since ?? was!.on : on } })

/** The latest first. What you have, put away, or put on your list on an earlier day is not news. */
export function newBooks(lib: Library, authors: Theirs[], fresh: Record<string, { on: string; of: Idea[] } | undefined>, today: string, away: ReadonlySet<string> = new Set()): Idea[] {
  const year = Number(today.slice(0, 4))
  const seen = new Set<string>()
  return authors.flatMap((a) => { const f = fresh[a.name]; return (f?.of ?? []).map((i) => ({ ...i, since: i.since ?? f!.on })) })
    .filter((i) => { const k = ideaKey(i); if (seen.has(k) || away.has(k) || !isNew(i.year, year) || !recent(i.since, today) || haveIt(lib, i)) return false; seen.add(k); const w = wantIt(lib, i); return !w || w.on === today })
    .sort((a, b) => b.since.localeCompare(a.since) || (b.year ?? 0) - (a.year ?? 0))
}

/** Which winners of the last two years this device knew, and since when: '' for those that were there from the start. */
export type Known = Record<string, string>
export interface Crowned { key: string; prize: string; year: number; title: string; author: string }
const latest = (today: string): Crowned[] => PRIZES.flatMap((p) => p.of.filter((w) => w.year >= Number(today.slice(0, 4)) - 1).map((w) => ({ key: `${p.id} ${w.year} ${w.title}`, prize: p.name, year: w.year, title: w.title, author: w.author })))
export function crowned(known: Known | null, today: string, of = latest(today)): { known: Known; news: Crowned[] } {
  const next: Known = Object.fromEntries(of.map((w) => [w.key, known ? known[w.key] ?? today : '']))
  return { known: next, news: of.filter((w) => next[w.key] && recent(next[w.key], today)) }
}
