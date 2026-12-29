/**
 * What is worth knowing before you start a book: what it would cost you in evenings, what others thought, whether
 * books like it tend to hold you. Facts, for and against; the choosing is yours. What speaks for a book in your own
 * record (an author you loved) is said by next.ts, as its reasons.
 */
import type { Book, Library } from '../domain'
import { hours } from '../../shared/words'
import { habitsOf, lasting, lengthOf, rateOf, says, type Habits, type Tried } from './insights'
import { kindOf } from './kinds'
import { pagesOf, paceOf, roundTime, secsFor, statusOf } from './shelf'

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
export const ratingWords = (b: Book) => (b.asked?.rating && (b.asked.raters ?? 0) >= 5 ? `Open Library’s readers give it ${b.asked.rating.toFixed(1)} out of 5, ${b.asked.raters!.toLocaleString('en-GB')} of them` : '')
/** Enough begun to speak of, and half of it put down. */
const shaky = (t: Tried | undefined) => (t && t.done + t.left >= 4 && t.left >= t.done ? t : undefined)

export function worthKnowing(b: Book, lib: Library, k: Knowing): string[] {
  const out: string[] = []
  const [kind, pages, begun] = [kindOf(b), pagesOf(b), statusOf(b) === 'reading']
  const secs = secsFor(b, k.wpm, begun)
  if (secs) out.push(`${pages ? `${pages.toLocaleString('en-GB')} pages, about ` : 'About '}${hours(roundTime(secs))}${begun ? ' left' : ''}${k.rate ? `. At the rate you’ve been reading, that’s ${lasting(secs, k.rate)}` : ''}`)
  else if (pages) out.push(`${pages.toLocaleString('en-GB')} pages`)
  const rated = ratingWords(b)
  if (rated) out.push(rated)

  if (b.series) {
    const before = b.seriesNo ? lib.books.filter((x) => x.id !== b.id && x.series === b.series && x.seriesNo !== undefined && x.seriesNo < b.seriesNo! && x.seriesNo >= 1) : []
    const next = before.filter((x) => statusOf(x) !== 'finished').sort((x, y) => x.seriesNo! - y.seriesNo!)[0]
    if (next) out.push(`It’s no. ${b.seriesNo} of ${b.series}, and you haven’t finished no. ${next.seriesNo}, ${next.title}`)
    else if (b.seriesNo && b.seriesNo > 1 && !before.length) out.push(`It’s no. ${b.seriesNo} of ${b.series}, and the ones before it aren’t here`)
    else if (b.seriesNo === 1) { const n = lib.books.filter((x) => x.series === b.series && !x.gone).length; out.push(n > 1 ? `The first of ${b.series}, ${n} of which you have` : `The first of ${b.series}`) }
  }
  const length = lengthOf(b)
  const [byLength, byGenre] = [length && shaky(k.habits.lengths.get(length)), kind.genres.map((g) => ({ g, t: shaky(k.habits.genres.get(g)) })).find((x) => x.t)]
  if (byLength && length !== 'short') out.push(`You put down ${byLength.left} of the ${byLength.done + byLength.left} books this long that you started`)
  else if (byGenre) out.push(`You put down ${byGenre.t!.left} of the ${byGenre.t!.done + byGenre.t!.left} that you started in ${says(byGenre.g)}`)
  const fresh = kind.genres.length > 0 && lib.books.some((x) => statusOf(x) === 'finished') && kind.genres.every((g) => !k.habits.genres.get(g)?.done)
  if (fresh) out.push(`New ground: you haven’t finished anything in ${kind.genres.slice(0, 2).map(says).join(' or ')} here`)

  const same = lib.books.filter((x) => x.id !== b.id && b.author && x.author === b.author)
  const most = same.map((x) => ({ x, n: k.marks.get(x.id) ?? 0 })).sort((p, q) => q.n - p.n)[0]
  if (most && most.n >= 3) out.push(`You marked ${most.n} passages in ${most.x.title}, by the same author`)
  const l = b.language?.slice(0, 2).toLowerCase()
  if (l && k.language && l !== k.language) out.push(`It’s in ${languageName(b.language)}`)
  return out
}
