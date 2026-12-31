/**
 * What to read next, out of what is already on the Kobo. No model and no network: each unread book is weighed
 * against the mood you're in, the time you have, and what your own finished books say you like. Every point it
 * gives has a reason that can be said in words, and the reasons are what is shown.
 */
import type { Book, Genre, Library, Period, Type } from '../domain'
import { habitsOf, leftAlone, lengthOf, says } from './insights'
import { isSure, kindOf, whenOf } from './kinds'
import { nameKey } from './names'
import { sameWork } from './openLibrary'
import { awards } from './prizes'
import { everRead, nextVolume, onPile, paceOf, secsFor, statusOf, tickedOff } from './shelf'
import { foundWants } from './wants'

export const MOODS = {
  lost: { name: 'A world to get lost in', types: { Fiction: 1.5 }, genres: { Fantasy: 2, 'Science fiction': 2, Adventure: 1.6, Historical: 1.4, 'Myth & folklore': 1.4, Literary: 0.4 }, long: 0.8 },
  light: { name: 'Something light', types: { 'Short stories': 0.6, 'Manga & comics': 0.8 }, genres: { Humour: 2.4, Romance: 1.2, 'Young readers': 1.4, Food: 1, Adventure: 0.8, Travel: 0.6 }, long: -0.9 },
  think: { name: 'Something to think about', types: { Essays: 1.6, 'Non-fiction': 0.5 }, genres: { Philosophy: 2.4, Psychology: 1.4, 'Politics & society': 1.5, Science: 1.2, History: 0.8, 'Religion & spirit': 0.8 }, long: 0 },
  dark: { name: 'Something dark', types: {}, genres: { 'Horror & gothic': 2.4, 'Crime & mystery': 1.9, Thriller: 1.9 }, long: 0 },
  quiet: { name: 'Something slow and quiet', types: { Poetry: 2, 'Memoir & letters': 1.3, Essays: 0.8 }, genres: { Nature: 2, 'Religion & spirit': 1.6, 'Arts & music': 0.8, Literary: 0.5 }, long: -0.2 },
  learn: { name: 'To learn something', types: { 'Non-fiction': 1.8 }, genres: { History: 1.5, Science: 1.8, Technology: 1.3, 'Work & money': 1.2, 'Language & books': 1.2, Psychology: 1.1, 'Body & health': 1, Biography: 1, 'Arts & music': 1 }, long: 0 },
  away: { name: 'Somewhere far away', types: {}, genres: { Travel: 2.2, Historical: 1.8, 'Myth & folklore': 1.8, Adventure: 1.3, History: 1.1 }, long: 0, periods: { Antiquity: 1.4, 'Middle Ages': 1.4, '1500–1799': 1 } },
  pictures: { name: 'Manga or comics', types: { 'Manga & comics': 3 }, genres: {}, long: 0 },
} satisfies Record<string, { name: string; types: Partial<Record<Type, number>>; genres: Partial<Record<Genre, number>>; long: number; periods?: Partial<Record<Period, number>> }>
export type Mood = keyof typeof MOODS
export const TIMES = { any: 'Any length', evening: 'An evening or two', week: 'A week or so', long: 'A long one' } as const
export type Time = keyof typeof TIMES
export interface Wish { mood: Mood | ''; time: Time; type: Type | ''; genre: Genre | ''; period: Period | ''; /** One of your own collections. */ shelf: string; /** The id of one, or 'any'. */ prize: string }
export const NO_WISH: Wish = { mood: '', time: 'any', type: '', genre: '', period: '', shelf: '', prize: '' }
export interface Pick { book: Book; score: number; why: string[] }

const HOUR = 3600
const fitsTime = (secs: number | undefined, t: Time) => t === 'any' || (secs !== undefined && (t === 'evening' ? secs <= 3.5 * HOUR : t === 'week' ? secs > 3 * HOUR && secs <= 9 * HOUR : secs > 8 * HOUR))

/** How a finished (or abandoned) book speaks for others like it. */
export const worth = (b: Book, marks: number) => {
  const v = b.mine.verdict
  const base = statusOf(b) === 'dropped' ? -1.5 : v === 'loved' ? 2 : v === 'liked' ? 1 : v === 'so-so' ? -1 : everRead(b) ? 0.4 : 0
  return base + (marks >= 8 ? 0.8 : marks >= 3 ? 0.4 : 0)
}
export interface Taste { authors: Map<string, { w: number; best: Book }>; genres: Map<Genre, { w: number; n: number }>; types: Map<Type, number> }
export function tasteOf(lib: Library): Taste {
  const marks = new Map<string, number>()
  for (const n of lib.notes) marks.set(n.book, (marks.get(n.book) ?? 0) + 1)
  const t: Taste = { authors: new Map(), genres: new Map(), types: new Map() }
  for (const b of lib.books) {
    // One you're reading again was still finished once.
    if (!everRead(b) && statusOf(b) !== 'dropped') continue
    const w = worth(b, marks.get(b.id) ?? 0)
    const k = kindOf(b)
    if (b.author) { const a = t.authors.get(b.author); t.authors.set(b.author, { w: (a?.w ?? 0) + w, best: a && worth(a.best, marks.get(a.best.id) ?? 0) >= w ? a.best : b }) }
    for (const g of k.genres) { const x = t.genres.get(g) ?? { w: 0, n: 0 }; t.genres.set(g, { w: x.w + w, n: x.n + (everRead(b) ? 1 : 0) }) }
    if (k.type) t.types.set(k.type, (t.types.get(k.type) ?? 0) + w)
  }
  return t
}
/** A little goes a long way, and a lot no further: twenty crime novels don't drown everything else. */
const soft = (w: number, most: number) => most * Math.tanh(w / 4)
const months = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))
const monthWords = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

export function weighAll(lib: Library, wish: Wish, today: string): Pick[] {
  const taste = tasteOf(lib)
  const { wpm } = paceOf(lib.books)
  const habits = habitsOf(lib, today)
  const mood = wish.mood ? (MOODS[wish.mood] as { name: string; types: Partial<Record<Type, number>>; genres: Partial<Record<Genre, number>>; long: number; periods?: Partial<Record<Period, number>> }) : null
  // A second copy of one you have read, or gave up on, is no news.
  const known = new Set(lib.books.filter((b) => b.author && (everRead(b) || statusOf(b) === 'dropped')).map(nameKey))
  const arrived = foundWants(lib)
  const won = awards(lib)
  const inSeries = (b: Book, no: number) => { const of = lib.books.filter((x) => x.series === b.series && x.seriesNo === no && x.id !== b.id); return of.find(everRead) ?? of[0] }
  return lib.books.flatMap((b): Pick[] => {
    if (b.gone) return []
    const s = statusOf(b)
    // One you put down months ago is a suggestion too.
    const stale = leftAlone(b, today)
    if ((s !== 'unread' && !stale) || (s === 'unread' && known.has(nameKey(b)))) return []
    const k = kindOf(b)
    const w = whenOf(b)
    const secs = secsFor(b, wpm, stale)
    if (wish.type && k.type !== wish.type) return []
    if (wish.genre && !k.genres.includes(wish.genre)) return []
    if (wish.period && (w?.period !== wish.period || !isSure(w))) return []
    if (wish.shelf && !b.shelves.includes(wish.shelf)) return []
    const prizes = won.get(b.id)
    if (wish.prize && !(wish.prize === 'any' ? prizes : prizes?.some((p) => p.id === wish.prize))) return []
    if (!fitsTime(secs, wish.time)) return []
    let score = 0
    const why: [number, string][] = []
    const say = (points: number, words: string) => { score += points; if (words) why.push([points, words]) }

    if (mood) {
      const g = k.genres.map((x) => [mood.genres[x] ?? 0, x] as const).sort((x, y) => y[0] - x[0])[0]
      const fit = (k.type ? mood.types[k.type] ?? 0 : 0) + (g?.[0] ?? 0) + (isSure(w) ? mood.periods?.[w!.period] ?? 0 : 0)
      if (fit <= 0) return []
      score += fit * 1.6
      if (mood.long && secs) score += mood.long * (secs > 8 * HOUR ? 1 : secs < 3 * HOUR ? -0.6 : 0)
    }
    const a = b.author ? taste.authors.get(b.author) : undefined
    // The one before it in the series says it already.
    const before = b.series && b.seriesNo && b.seriesNo > 1 ? inSeries(b, b.seriesNo - 1) : undefined
    if (a && a.w > 0) say(soft(a.w, 2.4), a.best.mine.verdict === 'loved' ? `You loved ${a.best.title}` : before === a.best ? '' : `You finished ${a.best.title}, by the same author`)
    else if (a) score += soft(a.w, 2)
    const liked = k.genres.flatMap((g) => { const x = taste.genres.get(g); return x ? [{ g, ...x }] : [] }).sort((x, y) => y.w - x.w)[0]
    if (liked && liked.w > 0) say(soft(liked.w, 1.8), liked.n > 1 ? `More ${says(liked.g)}: you’ve finished ${liked.n} already` : '')
    else if (liked) score += soft(liked.w, 1.2)
    if (k.type) score += soft(taste.types.get(k.type) ?? 0, 0.8)

    if (b.series && b.seriesNo && b.seriesNo > 1) {
      const read = before && everRead(before)
      if (read) say(2.2, `Next in ${b.series}: you’ve finished ${before.title}`)
      else if (before) score -= 6
      else score -= 0.8
    }
    const asked = arrived.find((x) => sameWork(b, x))
    if (asked) say(1.6, asked.why ? `You were looking for it: ${asked.why}` : 'You were looking for it')
    if (prizes) say(0.9, prizes[0].says)
    if (b.mine.next) say(2.5, 'You put it on your pile')
    if (stale) say(1.2, `You stopped at ${b.percent}% in ${monthWords(b.lastRead!)}`)
    else { const m = months(b.added, today); if (m >= 12) say(Math.min(1, m / 36), `It’s been waiting since ${monthWords(b.added)}`); else if (m <= 1) say(0.4, 'It’s new on your Kobo') }
    // What others thought tips a balance, no more; and a long one weighs less with someone who puts long ones down.
    const [stars, raters] = [b.asked?.rating, b.asked?.raters ?? 0]
    if (stars && raters >= 20) { const p = Math.max(-0.6, Math.min(0.8, (stars - 3.7) * 1.2)); if (stars >= 4.2) say(p, `Readers on Open Library rate it ${stars.toFixed(1)} out of 5`); else score += p }
    const long = lengthOf(b)
    const tried = long && habits.lengths.get(long)
    if (tried && tried.left >= 2 && tried.left >= tried.done) score -= 0.6
    // How long it is stands on the card already: a reason only for want of a better one.
    if (!why.length) why.push([0, wish.mood && k.genres[0] ? `It’s ${says(k.genres[0])}` : 'It’s waiting on your Kobo, unread'])
    return [{ book: b, score, why: why.sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, t]) => t) }]
  }).sort((x, y) => y.score - x.score || x.book.id.localeCompare(y.book.id))
}

const jitter = (id: string, deal: number) => { let h = deal * 2654435761 >>> 0; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return (h % 1000) / 1000 }
/** Three at a time, no author twice. `seen` have been dealt already and wait until there is nothing else. */
export function deal(picks: Pick[], seen: ReadonlySet<string>, round = 0, n = 3): Pick[] {
  const ranked = picks.map((p) => ({ p, s: p.score + jitter(p.book.id, round) * 0.8 - (seen.has(p.book.id) ? 100 : 0) })).sort((a, b) => b.s - a.s)
  const out: Pick[] = []
  for (const { p } of ranked) { if (out.length === n) break; if (!p.book.author || !out.some((o) => o.book.author === p.book.author)) out.push(p) }
  for (const { p } of ranked) { if (out.length === n) break; if (!out.includes(p)) out.push(p) }
  return out
}

/** What you have lined up: your pile, and the next volume of a series whose last one you finished not long ago. */
export function upNext(lib: Library, today: string): { book: Book; why: string }[] {
  const off = tickedOff(lib.books)
  const after = lib.books.filter((b) => b.finished && !off.has(b.id) && statusOf(b) === 'finished' && months(b.finished, today) <= 2).sort((a, b) => b.finished!.localeCompare(a.finished!))
    .flatMap((b) => { const n = nextVolume(lib.books, b); return n && !onPile(n) ? [{ book: n, why: `Comes after ${b.title}` }] : [] })
  const seen = new Set<string>()
  return [...lib.books.filter(onPile).map((book) => ({ book, why: 'On your pile' })), ...after].filter(({ book }) => !seen.has(book.id) && !!seen.add(book.id))
}
/** Genres that wait on the Kobo and that you've never begun a book of, with what waits. Nothing before you've finished a few. */
export function untried(lib: Library): { genre: Genre; books: Book[] }[] {
  if (lib.books.filter(everRead).length < 5) return []
  const begun = new Set(lib.books.filter((b) => everRead(b) || statusOf(b) !== 'unread').flatMap((b) => kindOf(b).genres))
  const by = new Map<Genre, Book[]>()
  for (const b of lib.books) if (!b.gone && statusOf(b) === 'unread' && !b.finished) for (const g of kindOf(b).genres) if (!begun.has(g)) by.set(g, [...(by.get(g) ?? []), b])
  return [...by].map(([genre, books]) => ({ genre, books })).sort((a, b) => b.books.length - a.books.length || a.genre.localeCompare(b.genre))
}
