/**
 * You as a reader: what you finished and when, what you read most, love most and mark most, how fast you go and what
 * you tend to put down. All of it out of your own library, on the device, and shown on Insights; choose.ts uses the
 * same figures to say what is worth knowing before you start a book.
 */
import { PERIODS, type Book, type Genre, type Library, type Period, type Type } from '../domain'
import { list, plural } from '../../shared/words'
import { kindOf, periodFor } from './kinds'
import { pagesOf, paceOf, secsFor, statusOf } from './shelf'

const DAY = 86_400_000
const ms = (day: string) => Date.parse(`${day}T12:00:00Z`)
const days = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY)
const isDay = (d: string | undefined): d is string => !!d && !Number.isNaN(ms(d))

/* ── what you read, and when ─────────────────────────────────────────────── */
export const finishedOf = (lib: Library) => lib.books.filter((b) => statusOf(b) === 'finished')
export interface Month { key: string; books: Book[] }
/** The last twelve months, the oldest first, each with what was finished in it. */
export function monthsOf(lib: Library, today: string): Month[] {
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))]
  const done = finishedOf(lib)
  return Array.from({ length: 12 }, (_, i) => {
    const n = y * 12 + (m - 1) - (11 - i)
    const key = `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
    return { key, books: done.filter((b) => b.finished?.startsWith(key)).sort((a, b) => a.finished!.localeCompare(b.finished!)) }
  })
}
/** Finished this year, and by the same day last year. `before` is null without a record of last year. */
export function yearSoFar(lib: Library, today: string): { year: string; n: number; before: number | null } {
  const [year, last] = [today.slice(0, 4), String(Number(today.slice(0, 4)) - 1)]
  const done = finishedOf(lib).map((b) => b.finished).filter(isDay)
  const by = (y: string) => done.filter((d) => d.startsWith(y) && d.slice(5) <= today.slice(5)).length
  return { year, n: by(year), before: done.some((d) => d.slice(0, 4) <= last) ? by(last) : null }
}

/* ── how much, and how fast ──────────────────────────────────────────────── */
/** How far back "lately" goes. */
const LATELY = 180
/**
 * Seconds a day you have been reading lately, by the Kobo's clock. A book's time is spread over the days between its
 * first and its last, so it works from one reading and on a phone. Null while there is too little to go by.
 */
export function rateOf(lib: Library, today: string): number | null {
  let [secs, first] = [0, 0]
  for (const b of lib.books) {
    if (!b.secsRead || !isDay(b.lastRead) || !isDay(b.started)) continue
    const ago = days(b.lastRead, today)
    const long = Math.max(1, days(b.started, b.lastRead) + 1)
    const since = Math.min(LATELY, ago + long)
    if (ago < 0 || ago >= LATELY) continue
    secs += b.secsRead * Math.min(1, (since - ago) / long)
    first = Math.max(first, since)
  }
  return first >= 21 && secs >= 3 * 3600 ? secs / first : null
}
/** How long that is in days of your life, said as loosely as it is known. */
export function lasting(secs: number, rate: number): string {
  const d = secs / rate
  if (d < 1.6) return 'a day or so'
  if (d < 11) return `${Math.round(d)} days`
  if (d < 60) return plural(Math.max(2, Math.round(d / 7)), 'week')
  if (d < 640) return plural(Math.max(2, Math.round(d / 30.4)), 'month')
  return plural(Math.max(2, Math.round(d / 365)), 'year')
}
/** The day you'd be done, or nothing when it is too far off to mean anything. */
export function doneBy(secs: number, rate: number, today: string): string | undefined {
  const d = Math.max(1, Math.round(secs / rate))
  return d <= 120 ? new Date(ms(today) + d * DAY).toISOString().slice(0, 10) : undefined
}

/* ── where your interest is ──────────────────────────────────────────────── */
export type By = 'genre' | 'type' | 'period'
export interface Interest { name: string; /** On the Kobo, or read. */ have: number; read: number; loved: number; marks: number; secs: number }
const groupsOf = (b: Book, by: By): string[] => (by === 'genre' ? kindOf(b).genres : by === 'type' ? [kindOf(b).type ?? ''] : [periodFor(b) ?? '']).filter(Boolean)
/** Most read first: by books, then by the time and the pencil you gave them. Periods stay in their own order. */
export function interestsOf(lib: Library, by: By): Interest[] {
  const marks = new Map<string, number>()
  for (const n of lib.notes) marks.set(n.book, (marks.get(n.book) ?? 0) + 1)
  const out = new Map<string, Interest>()
  for (const b of lib.books) {
    const read = statusOf(b) === 'finished'
    if (b.gone && !read) continue
    for (const g of groupsOf(b, by)) {
      const x = out.get(g) ?? { name: g, have: 0, read: 0, loved: 0, marks: 0, secs: 0 }
      out.set(g, { name: g, have: x.have + 1, read: x.read + (read ? 1 : 0), loved: x.loved + (b.mine.verdict === 'loved' ? 1 : 0), marks: x.marks + (marks.get(b.id) ?? 0), secs: x.secs + b.secsRead })
    }
  }
  if (by === 'period') return PERIODS.flatMap((p) => out.get(p.name) ?? [])
  return [...out.values()].sort((a, b) => b.read - a.read || b.secs + b.marks * 300 - (a.secs + a.marks * 300) || b.have - a.have || a.name.localeCompare(b.name))
}
/** A genre inside a sentence. */
export const says = (g: string) => (g === 'Literary' ? 'literary fiction' : g === 'Historical' ? 'historical fiction' : g === 'Young readers' ? 'books for young readers' : g[0].toLowerCase() + g.slice(1))
/** What stands out, in sentences. Nothing is said on too few books. */
export function standsOut(lib: Library): string[] {
  const xs = interestsOf(lib, 'genre')
  const out: string[] = []
  const read = finishedOf(lib).length
  if (read < 5 || !xs.length) return out
  if (xs[0].read >= 3) out.push(`More of what you finished is ${says(xs[0].name)} than anything else: ${xs[0].read} of ${read} books.`)
  const said = xs.filter((x) => x.read >= 3)
  const loved = [...said].filter((x) => x.loved >= 2).sort((a, b) => b.loved / b.read - a.loved / a.read)[0]
  if (loved) out.push(`What you love most often is ${says(loved.name)}: ${loved.loved} of the ${loved.read} you read.`)
  const marked = [...said].filter((x) => x.marks >= 5).sort((a, b) => b.marks / b.read - a.marks / a.read)[0]
  if (marked) out.push(`Your pencil is busiest in ${says(marked.name)}, with ${plural(marked.marks, 'mark')}.`)
  const l = lately(lib)
  if (l) out.push(l)
  return out
}
/** Is the last dozen unlike the ones before it? */
function lately(lib: Library): string | undefined {
  const done = finishedOf(lib).filter((b) => isDay(b.finished)).sort((a, b) => b.finished!.localeCompare(a.finished!))
  const [now, before] = [done.slice(0, 12), done.slice(12)]
  if (now.length < 8 || before.length < 8) return undefined
  const share = (bs: Book[], g: Genre) => bs.filter((b) => kindOf(b).genres.includes(g)).length / bs.length
  const best = [...new Set(now.flatMap((b) => kindOf(b).genres))].map((g) => ({ g, up: share(now, g) - share(before, g) })).sort((a, b) => b.up - a.up)[0]
  if (!best || best.up < 0.2) return undefined
  const n = now.filter((b) => kindOf(b).genres.includes(best.g)).length
  return `Lately it’s more ${says(best.g)}: ${n} of your last ${now.length} books.`
}
/** Authors you came back to. */
export function returnedTo(lib: Library): { author: string; books: Book[] }[] {
  const by = new Map<string, Book[]>()
  for (const b of finishedOf(lib)) if (b.author) by.set(b.author, [...(by.get(b.author) ?? []), b])
  return [...by].filter(([, bs]) => bs.length > 1).map(([author, books]) => ({ author, books })).sort((a, b) => b.books.length - a.books.length || a.author.localeCompare(b.author))
}
/** What is on the Kobo in some number, and you have read nothing of. */
export function untried(lib: Library): { name: Genre; n: number }[] {
  return interestsOf(lib, 'genre').filter((x) => !x.read && x.have >= 2).sort((a, b) => b.have - a.have).map((x) => ({ name: x.name as Genre, n: x.have }))
}

/* ── what you finish, and what you put down ──────────────────────────────── */
/** Begun and not touched for two months, or given up. One nearly done doesn't count as put down. */
export const putDown = (b: Book, today: string) => statusOf(b) === 'dropped' || (statusOf(b) === 'reading' && b.percent < 90 && isDay(b.lastRead) && days(b.lastRead, today) >= 60)
export type Length = 'short' | 'middling' | 'long'
export const LENGTHS: Record<Length, string> = { short: 'short books, under 200 pages', middling: 'books of 200 to 450 pages', long: 'long books, over 450 pages' }
export const lengthOf = (b: Book): Length | undefined => { const p = pagesOf(b); return !p || kindOf(b).type === 'Manga & comics' ? undefined : p < 200 ? 'short' : p <= 450 ? 'middling' : 'long' }
export interface Tried { done: number; left: number }
export interface Habits { lengths: Map<Length, Tried>; types: Map<Type, Tried>; genres: Map<Genre, Tried> }
export function habitsOf(lib: Library, today: string): Habits {
  const h: Habits = { lengths: new Map(), types: new Map(), genres: new Map() }
  const add = <K,>(m: Map<K, Tried>, k: K, done: boolean) => { const t = m.get(k) ?? { done: 0, left: 0 }; m.set(k, done ? { ...t, done: t.done + 1 } : { ...t, left: t.left + 1 }) }
  for (const b of lib.books) {
    const done = statusOf(b) === 'finished'
    if (!done && !putDown(b, today)) continue
    const [l, k] = [lengthOf(b), kindOf(b)]
    if (l) add(h.lengths, l, done)
    if (k.type) add(h.types, k.type, done)
    k.genres.forEach((g) => add(h.genres, g, done))
  }
  return h
}

/** How you read, in sentences. */
export function howYouRead(lib: Library, today: string): string[] {
  const out: string[] = []
  const [rate, pace, habits] = [rateOf(lib, today), paceOf(lib.books), habitsOf(lib, today)]
  if (rate) { const m = Math.round((rate * 7) / 60 / 30) * 30; out.push(`Lately you’ve read about ${m < 60 ? `${Math.max(10, Math.round((rate * 7) / 600) * 10)} minutes` : `${m / 60} ${m === 60 ? 'hour' : 'hours'}`} a week.`) }
  if (pace.yours) out.push(`Your pace is about ${Math.round(pace.wpm / 10) * 10} words a minute, so a book of 300 pages takes you some ${Math.round((300 * 280) / pace.wpm / 60)} hours.`)
  const waiting = lib.books.filter((b) => !b.gone && statusOf(b) === 'unread')
  const secs = waiting.reduce((n, b) => n + (secsFor(b, pace.wpm) ?? 0), 0)
  if (rate && waiting.length > 2 && secs) out.push(`The ${waiting.length} unread books on the Kobo would last you about ${lasting(secs, rate)}.`)
  const tried = (Object.keys(LENGTHS) as Length[]).flatMap((l) => { const t = habits.lengths.get(l); return t && t.done + t.left >= 3 ? [`${t.done} of ${t.done + t.left} ${LENGTHS[l]}`] : [] })
  if (tried.length > 1) out.push(`Of what you started, you finished ${list(tried)}.`)
  return out
}
export type { Period }
