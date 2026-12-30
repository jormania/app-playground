/**
 * What is worth knowing before you start a book: what it would cost you in evenings, what others thought, whether
 * books like it tend to hold you. Facts, for and against; the choosing is yours. What speaks for a book in your own
 * record (an author you loved) is said by next.ts, as its reasons.
 */
import type { Book, Library } from '../domain'
import { hours, plural } from '../../shared/words'
import { habitsOf, lasting, lengthOf, rateOf, says, type Habits, type Tried } from './insights'
import { kindOf } from './kinds'
import { everRead, pagesOf, paceOf, roundTime, secsFor, statusOf } from './shelf'

export interface Knowing { rate: number | null; wpm: number; habits: Habits; language?: string; marks: Map<string, number> }
/** Worked out once for a screen, and not for each book on it. */
export function knowingOf(lib: Library, today: string): Knowing {
  const by = new Map<string, number>()
  for (const b of lib.books) { const l = b.language?.slice(0, 2).toLowerCase(); if (l) by.set(l, (by.get(l) ?? 0) + 1) }
  const marks = new Map<string, number>()
  for (const n of lib.notes) marks.set(n.book, (marks.get(n.book) ?? 0) + 1)
  return { rate: rateOf(lib, today), wpm: paceOf(lib.books).wpm, habits: habitsOf(lib, today), language: [...by].sort((a, b) => b[1] - a[1])[0]?.[0], marks }
}
export const languageName = (code?: string) => { if (!code) return ''; try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code.replace('_', '-')) ?? code } catch { return code } }
/** Few raters say little. */
export const ratingWords = (b: Book) => (b.asked?.rating && (b.asked.raters ?? 0) >= 5 ? `Readers on Open Library rate it ${b.asked.rating.toFixed(1)} out of 5 (${b.asked.raters!.toLocaleString('en-GB')} ratings)` : '')
/** Enough begun to speak of, and half of it put down. */
const shaky = (t: Tried | undefined) => (t && t.done + t.left >= 4 && t.left >= t.done ? t : undefined)

/** What each line is about, so a card can leave out what it says elsewhere. */
export interface Worth { of: 'length' | 'rating' | 'series' | 'habit' | 'new' | 'marks' | 'language' | 'begun'; words: string }
export function worthKnowing(b: Book, lib: Library, k: Knowing): Worth[] {
  const out: Worth[] = []
  const say = (of: Worth['of'], words: string) => { out.push({ of, words }) }
  const [kind, pages, begun] = [kindOf(b), pagesOf(b), statusOf(b) === 'reading']
  const secs = secsFor(b, k.wpm, begun)
  if (secs) say('length', `${sizeWords(b, k.wpm)}${k.rate ? `. At your current rate, that’s ${lasting(secs, k.rate)}` : ''}`)
  else if (pages) say('length', plural(pages, 'page'))
  // Sent to the Kobo again, or marked unread there: it has lost your place, and you may not know you had one.
  if (statusOf(b) === 'unread' && b.secsRead >= 1800) say('begun', `You’ve already spent ${hours(roundTime(b.secsRead))} in it, though the Kobo has it as not started`)
  const rated = ratingWords(b)
  if (rated) say('rating', rated)

  if (b.series) {
    const before = b.seriesNo ? lib.books.filter((x) => x.id !== b.id && x.series === b.series && x.seriesNo !== undefined && x.seriesNo < b.seriesNo! && x.seriesNo >= 1) : []
    const next = before.filter((x) => !everRead(x) && !before.some((y) => y.seriesNo === x.seriesNo && everRead(y))).sort((x, y) => x.seriesNo! - y.seriesNo!)[0]
    if (next) say('series', `It’s book ${b.seriesNo} of ${b.series}, and you haven’t finished book ${next.seriesNo}, ${next.title}`)
    else if (b.seriesNo && b.seriesNo > 1 && !before.length) say('series', `It’s book ${b.seriesNo} of ${b.series}, and the earlier ones aren’t on your Kobo`)
    else if (b.seriesNo === 1) { const n = lib.books.filter((x) => x.series === b.series && !x.gone).length; say('series', n > 1 ? `It’s the first book of ${b.series}, and you have ${n} of them` : `It’s the first book of ${b.series}`) }
  }
  const length = lengthOf(b)
  const [byLength, byGenre] = [length && shaky(k.habits.lengths.get(length)), kind.genres.map((g) => ({ g, t: shaky(k.habits.genres.get(g)) })).find((x) => x.t)]
  if (byLength && length !== 'short') say('habit', `Books this long can lose you: you put down ${byLength.left} of ${byLength.done + byLength.left}`)
  else if (byGenre) say('habit', `You often put down ${says(byGenre.g)}: ${byGenre.t!.left} of ${byGenre.t!.done + byGenre.t!.left} so far`)
  const fresh = kind.genres.length > 0 && lib.books.some(everRead) && kind.genres.every((g) => !k.habits.genres.get(g)?.done)
  if (fresh) say('new', `New ground for you: you haven’t finished any ${kind.genres.slice(0, 2).map(says).join(' or ')} yet`)

  const same = lib.books.filter((x) => x.id !== b.id && b.author && x.author === b.author)
  const most = same.map((x) => ({ x, n: k.marks.get(x.id) ?? 0 })).sort((p, q) => q.n - p.n)[0]
  if (most && most.n >= 3) say('marks', `You marked ${most.n} passages in ${most.x.title}, by the same author`)
  const l = b.language?.slice(0, 2).toLowerCase()
  if (l && k.language && l !== k.language) say('language', `It’s in ${languageName(b.language)}`)
  return out
}
/** "230 pages, about 5 h", or what is left of one you began. */
export function sizeWords(b: Book, wpm: number): string {
  const [pages, begun] = [pagesOf(b), statusOf(b) === 'reading']
  const secs = secsFor(b, wpm, begun)
  return [pages && plural(pages, 'page'), secs && `about ${hours(roundTime(secs))}${begun ? ' left' : ''}`].filter(Boolean).join(', ')
}
