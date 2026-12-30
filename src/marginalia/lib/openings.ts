/**
 * How a book really begins. What stands first in a file is often a copyright page, a list of the author's other books,
 * thanks, or somebody else's words, and none of those is an opening. Used where a beginning is taken out of a file
 * (epub.ts), where it is shown, and for the tasters: three openings with nobody's name on them.
 */
import type { Book, Library } from '../domain'
import { kindOf } from './kinds'
import { bareOf, bareTitle, letters, surnames } from './openLibrary'
import { onPile, statusOf } from './shelf'

/** Only ever on the page with the small print, so whatever stands with it is no opening either. */
const RIGHTS = /©|\bcopyright(?:ed|s)?\b|rights reserved|\bisbn\b|library of congress|cataloging|\bfirst (?:\w+ )?(?:published|edition)\b|^\W*published (?:by|in|simult)|publishing group|permission to (?:reproduce|use|quote)|without (?:the )?(?:prior|express|written) (?:written )?(?:permission|consent)|for your personal use|(?:is|are) (?:a )?works? of fiction|resemblance to (?:actual|real)|to be identified as the author|\bcover (?:photograph|design|art|image|illustration)|\bphotograph ©|digital edition|ebook edition|digitale editie|toate drepturile|first appeared in|is excerpted from/i
/** Thanks, credits for pictures, an entry in a bibliography. */
const APART = /\bmy (?:deepest|warmest|heartfelt|sincere)? ?thanks\b|\backnowledge?ments?\b|\bi (?:would|should|'d|’d) like to thank\b|\bgrateful to\b|\bdeserves? notice in this connection\b|^\d+\.\s.*(?:library|museum|gallery|collection|alamy|getty)|\((?:[\p{L} .]+, )?(?:1[5-9]|20)\d\d\)\.?$|^\p{Lu}[\p{L}’'-]+, \p{Lu}\.,? /iu
/** Somebody else's words over the book: the line with their name. */
const SIGNED = /^\W{0,2}[—–-]{1,2}\s*[\p{Lu}‘“]/u
/** A few words about whoever wrote it. */
const ofTheAuthor = (p: string, author: string) => { const head = letters(p.slice(0, 80)).split(' '); return surnames(author).some((n) => head.includes(n)) && /\b(?:was born|born in|is (?:a|an|the|one of)|has written|graduated?|lives in|s-a născut|s-a nascut|a ştiut|a scris)\b/i.test(p) }
const isSentence = (p: string) => (/[.!?…]["”’»)]*$/.test(p) ? p.split(/\s+/).length >= 3 : p.split(/\s+/).length >= 14)
export const smallPrint = (p: string) => RIGHTS.test(p)

/** Its opening without what only stands before it; undefined where that is all there is. */
export function openingIn(text: string | undefined, author = ''): string | undefined {
  if (!text || RIGHTS.test(text)) return undefined
  let ps = text.split('\n').map((p) => p.trim()).filter(Boolean)
  // Words somebody signed belong to them, with the line under them.
  const signed = ps.slice(0, 5).reduce((last, p, i) => (SIGNED.test(p) && p.split(/\s+/).length <= 16 ? i : last), -1)
  if (signed > 0) ps = ps.slice(signed + 1)
  if (ps.filter((p) => /^\d+\.\s/.test(p)).length * 2 > ps.length) return undefined // a list of pictures
  ps = ps.filter((p) => !APART.test(p) && !(author && ofTheAuthor(p, author)))
  const from = ps.findIndex((p) => isSentence(p) && p !== p.toUpperCase())
  if (from < 0) return undefined
  const out = ps.slice(from).join('\n')
  return out.length >= 40 && /[.!?…]/.test(out) ? out : undefined
}
export const openingOf = (b: Pick<Book, 'begins' | 'author'>) => openingIn(b.begins, b.author)

/** A book that talks about itself is an introduction, and gives away what it is. */
const ITSELF = /\b(?:this|the present) (?:book|volume|novel|collection|edition|chapter)\b|\bthese (?:essays|stories|pages)\b|\bchapter \d|\bin this (?:book|chapter)\b|\bcartea (?:aceasta|de fata|de față)\b|\baceast[aă] carte\b/i
/** An opening nobody can tell the book by: neither its title in it nor who wrote it. */
export function tasteOfIt(b: Book): string | undefined {
  if (kindOf(b).type === 'Manga & comics') return undefined
  const text = openingOf(b)
  // It starts mid-sentence, or its letters came out broken ("ºi" for "și"): readable, but nothing to be tempted by.
  if (!text || text.length < 90 || ITSELF.test(text) || /^\W*\p{Ll}/u.test(text) || /[ºþ¿]\p{L}/u.test(text)) return undefined
  const [hay, title] = [` ${letters(text)} `, bareOf(letters(bareTitle(b.title)))]
  if ((title.length >= 3 && hay.includes(` ${title} `)) || surnames(b.author).some((n) => n.length >= 3 && hay.includes(` ${n} `))) return undefined
  if (text.length <= 430) return text
  const cut = text.slice(0, 430)
  const end = [...cut.matchAll(/[.!?…]["”’»)]*(?=\s)/g)].at(-1)
  return end && end.index > 160 ? cut.slice(0, end.index + end[0].length) : `${cut.replace(/\s+\S*$/, '')} …`
}

const mixed = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Math.imul(h ^ (h >>> 15), 2654435761) >>> 0 }
export interface Taster { book: Book; text: string }
/** Three unread books by how they begin, by chance and by three different hands. All of them come by before one comes back. */
export function tasters(lib: Library, day: string, round: number, n = 3): { three: Taster[]; all: number } {
  const all = lib.books.flatMap((b): Taster[] => { if (b.gone || statusOf(b) !== 'unread' || b.finished || onPile(b)) return []; const text = tasteOfIt(b); return text ? [{ book: b, text }] : [] })
    .sort((a, b) => mixed(`${day}${a.book.id}`) - mixed(`${day}${b.book.id}`) || a.book.id.localeCompare(b.book.id))
  const rounds: Taster[][] = []
  for (let left = all; left.length;) {
    const three: Taster[] = []
    for (const t of left) if (three.length < n && !three.some((x) => x.book.author === t.book.author)) three.push(t)
    for (const t of left) if (three.length < n && !three.includes(t)) three.push(t)
    rounds.push(three)
    left = left.filter((t) => !three.includes(t))
  }
  return { three: rounds.length ? rounds[round % rounds.length] : [], all: all.length }
}
