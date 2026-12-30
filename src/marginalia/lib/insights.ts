/**
 * You as a reader: what you finished and when, what you read most, love most and mark most, how fast you go and what
 * you tend to put down. All of it out of your own library, on the device, and shown on Insights; choose.ts uses the
 * same figures to say what is worth knowing before you start a book.
 */
import { PERIODS, type Book, type Genre, type Library, type Period, type Type } from '../domain'
import { list, plural } from '../../shared/words'
import { kindOf, periodFor } from './kinds'
import { everRead, pagesOf, paceOf, secsFor, statusOf } from './shelf'

const DAY = 86_400_000
const ms = (day: string) => Date.parse(`${day}T12:00:00Z`)
const days = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY)
const isDay = (d: string | undefined): d is string => !!d && !Number.isNaN(ms(d))

/* ── what you read, and when ─────────────────────────────────────────────── */
export const finishedOf = (lib: Library) => lib.books.filter(everRead)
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
 * first and its last, so it works from one reading and on a phone. Null while there is too little to go by. `over` is
 * how many days it looks back: fewer than LATELY while the record is younger than that.
 */
export function latelyOf(lib: Library, today: string): { rate: number; over: number } | null {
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
  return first >= 21 && secs >= 3 * 3600 ? { rate: secs / first, over: first } : null
}
export const rateOf = (lib: Library, today: string): number | null => latelyOf(lib, today)?.rate ?? null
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
/**
 * The days you'd be done with several books, read one after the other in the order given: they share the same evenings,
 * so each waits for those before it. `whole` is the time for all of them, missing when one's length isn't known.
 */
export function oneByOne(books: Book[], wpm: number, rate: number | null, today: string): { days: Map<string, string>; whole?: number } {
  const days = new Map<string, string>()
  let [sum, all] = [0, true]
  for (const b of books) {
    const secs = secsFor(b, wpm, true)
    if (secs === undefined) { all = false; continue }
    sum += secs
    const day = rate ? doneBy(sum, rate, today) : undefined
    if (day) days.set(b.id, day)
  }
  return { days, whole: all && sum > 0 ? sum : undefined }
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
    const read = everRead(b)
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
/** A genre standing by itself: "Literary" alone says little. */
export const genreName = (g: string) => { const s = says(g); return s[0].toUpperCase() + s.slice(1) }
/** What stands out, in sentences. Nothing is said on too few books. */
export function standsOut(lib: Library): { most?: string; taste: string[] } {
  const xs = interestsOf(lib, 'genre')
  const out: string[] = []
  let most: string | undefined
  const read = finishedOf(lib).length
  if (read < 5 || !xs.length) return { taste: out }
  // Out of how many isn't said: books that aren't sorted yet would count against it.
  const top = xs.filter((x) => x.read === xs[0].read).map((x) => says(x.name))
  const said = xs.filter((x) => x.read >= 3)
  const loved = [...said].filter((x) => x.loved >= 2).sort((a, b) => b.loved / b.read - a.loved / a.read)[0]
  // One genre that is both is one sentence, not two that say nearly the same.
  const both = loved && top.length === 1 && loved.name === xs[0].name
  if (both) most = (`You’ve finished more ${top[0]} than anything else, and you loved ${loved.loved} of those ${loved.read} books.`)
  else if (xs[0].read >= 3 && top.length <= 3) most = (`You’ve finished more ${list(top)} than anything else: ${plural(xs[0].read, 'book')}${top.length > 1 ? ' each' : ''}.`)
  if (loved && !both) out.push(`Your favourites are most often ${says(loved.name)}: you loved ${loved.loved} of the ${loved.read} you read.`)
  const marked = [...said].filter((x) => x.marks >= 5).sort((a, b) => b.marks / b.read - a.marks / a.read)[0]
  if (marked) out.push(`Your pencil is busiest in ${says(marked.name)}, with ${plural(marked.marks, 'mark')}.`)
  const l = lately(lib)
  if (l) out.push(l)
  return { most, taste: out }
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
export const LENGTHS: Record<Length, string> = { short: 'short books', middling: 'mid-length books', long: 'long books' }
export const lengthOf = (b: Book): Length | undefined => { const p = pagesOf(b); return !p || kindOf(b).type === 'Manga & comics' ? undefined : p < 200 ? 'short' : p <= 450 ? 'middling' : 'long' }
export interface Tried { done: number; left: number }
export interface Habits { lengths: Map<Length, Tried>; types: Map<Type, Tried>; genres: Map<Genre, Tried> }
export function habitsOf(lib: Library, today: string): Habits {
  const h: Habits = { lengths: new Map(), types: new Map(), genres: new Map() }
  const add = <K,>(m: Map<K, Tried>, k: K, done: boolean) => { const t = m.get(k) ?? { done: 0, left: 0 }; m.set(k, done ? { ...t, done: t.done + 1 } : { ...t, left: t.left + 1 }) }
  for (const b of lib.books) {
    const done = everRead(b)
    if (!done && !putDown(b, today)) continue
    const [l, k] = [lengthOf(b), kindOf(b)]
    if (l) add(h.lengths, l, done)
    if (k.type) add(h.types, k.type, done)
    k.genres.forEach((g) => add(h.genres, g, done))
  }
  return h
}

/** Whether you finish what you start. Lengths come into it only where they make a difference. */
function whatYouFinish(lib: Library, today: string, { lengths }: Habits): string | undefined {
  const [done, left] = [finishedOf(lib).length, lib.books.filter((b) => !everRead(b) && putDown(b, today)).length]
  const all = done + left
  if (all < 5) return undefined
  const tried = [...lengths].map(([l, t]) => ({ l, done: t.done, all: t.done + t.left })).filter((t) => t.all >= 3).sort((a, b) => b.done / b.all - a.done / a.all)
  const [best, worst] = [tried[0], tried.at(-1)]
  if (!left) return `You finish what you start: all ${all} books so far${['short', 'long'].every((l) => tried.some((t) => t.l === l)) ? ', short and long alike' : ''}.`
  if (best && worst && best.done / best.all - worst.done / worst.all >= 0.25) return `You’re more likely to finish ${LENGTHS[best.l]} than ${LENGTHS[worst.l]}: ${best.done} of ${best.all}, against ${worst.done} of ${worst.all}.`
  return `${done / all >= 0.75 ? 'You finish most of what you start' : 'You don’t mind putting a book down'}: ${done} of ${all} finished so far.`
}

/** One thing worth knowing at a glance: a number, what it counts, and what puts it in proportion. */
export interface Figure { n: string; of: string; more?: string }
const hoursWords = (secs: number) => { const m = Math.round(secs / 60 / 30) * 30; return m < 60 ? `${Math.max(10, Math.round(secs / 600) * 10)} min` : `${m / 60} h` }
/** What says most about your reading. A figure with nothing behind it is left out. */
export function atAGlance(lib: Library, today: string): Figure[] {
  const [so, done, now] = [yearSoFar(lib, today), finishedOf(lib).length, latelyOf(lib, today)]
  const secs = lib.books.reduce((n, b) => n + b.secsRead, 0)
  const diff = so.before === null ? null : so.n - so.before
  const out: Figure[] = [
    { n: String(so.n), of: `${so.n === 1 ? 'book' : 'books'} finished in ${so.year}`, more: diff === null ? undefined : diff === 0 ? 'the same as by this day last year' : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than by this day last year` },
    { n: String(done), of: `${done === 1 ? 'book' : 'books'} finished in all`, more: secs > 3600 ? `${Math.round(secs / 3600)} hours of reading, unfinished books too` : undefined },
  ]
  if (now) out.push({ n: hoursWords(now.rate * 7), of: 'of reading a week', more: `on average, over the last ${now.over >= 170 ? 'six months' : plural(Math.round(now.over / 7), 'week')}` })
  if (lib.notes.length) out.push({ n: String(lib.notes.length), of: lib.notes.length === 1 ? 'passage marked' : 'passages marked', more: `in ${plural(new Set(lib.notes.map((n) => n.book)).size, 'book')}` })
  return out
}
/** The months you finished most in, when one or two stand out. */
export function fullest(months: Month[]): string | undefined {
  const most = Math.max(0, ...months.map((m) => m.books.length))
  const best = months.filter((m) => m.books.length === most)
  if (most < 2 || best.length > 2) return undefined
  const name = (key: string) => new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long' })
  return `You finished most in ${list(best.map((m) => name(m.key)))}: ${plural(most, 'book')}${best.length > 1 ? ' each' : ''}.`
}
/** How you read: your pace, how long your unread books would last, and whether you finish what you start. */
export function howYouRead(lib: Library, today: string): { figures: Figure[]; ends?: string } {
  const figures: Figure[] = []
  const [rate, pace] = [rateOf(lib, today), paceOf(lib.books)]
  if (pace.yours) figures.push({ n: `${Math.round((300 * 280) / pace.wpm / 60)} h`, of: 'for a book of 300 pages', more: `at about ${Math.round(pace.wpm / 10) * 10} words a minute` })
  const waiting = lib.books.filter((b) => !b.gone && statusOf(b) === 'unread')
  // Only those whose length is known are in the sum, so only those are counted.
  const timed = waiting.filter((b) => secsFor(b, pace.wpm))
  const secs = timed.reduce((n, b) => n + secsFor(b, pace.wpm)!, 0)
  if (rate && timed.length > 2) figures.push({ n: lasting(secs, rate), of: 'of unread books on your Kobo', more: `${timed.length === waiting.length ? timed.length : `${timed.length} of your ${waiting.length}`} books, at the rate you read now` })
  return { figures, ends: whatYouFinish(lib, today, habitsOf(lib, today)) }
}
/** How many finished books an answer about your interests can't count, because the app doesn't know that of them. */
export const unknownOf = (lib: Library, by: By) => finishedOf(lib).filter((b) => !groupsOf(b, by).length).length
export type { Period }
