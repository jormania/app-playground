/** Where you stand with a prize: which of its books you have read, which wait on the Kobo, and which you haven't got. */
import type { Book, Library } from '../domain'
import { PRIZES, type Prize, type Winner } from '../data/prizes'
import { foldText } from '../../shared/text'
import { bareOf, bareTitle, isWork, letters, surnames, tailOf } from './openLibrary'
import { everRead, statusOf } from './shelf'

export interface Held { won: Winner; book: Book }
export interface Standing { prize: Prize; /** Not read to the end, the ones you're in first. */ waiting: Held[]; read: Held[]; lacking: Winner[] }

const keyOf = (title: string) => bareOf(letters(bareTitle(title)))
const TITLES = new Map(PRIZES.flatMap((p) => p.of.map((w) => [keyOf(w.title), w] as const)))
/** *Wolf Hall: Bring Up the Bodies* is the second of them, and not *Wolf Hall*. */
const isTail = (b: Book) => { const w = TITLES.get(tailOf(b.title)); return !!w && surnames(b.author).some((n) => surnames(w.author).includes(n)) }
/** Every prize against the library. A title alone proves nothing (*Holiday*, *Trust*): the author has to agree. */
export function standings(lib: Pick<Library, 'books'>): Standing[] {
  const by = new Map<string, Book[]>()
  const put = (k: string, b: Book) => { if (k) by.set(k, [...(by.get(k) ?? []), b]) }
  for (const b of lib.books) {
    // One you read and took off the Kobo since is still read.
    if (b.dropped || !b.author || (b.gone && !everRead(b))) continue
    const tail = tailOf(b.title)
    for (const k of new Set(isTail(b) ? [tail] : [keyOf(b.title), tail, b.asked?.title ? keyOf(b.asked.title) : ''])) put(k, b)
    // Files come with the two mixed up: "Paddy Clarke" by "Paddy Clarke Ha Ha Ha".
    put(`by ${letters(b.author)}`, b)
  }
  const find = (w: Winner): Book | undefined => {
    const found = [w.title, ...(w.also ? [w.also] : [])].flatMap((title) => [...(by.get(keyOf(title)) ?? []).filter((b) => isWork(b, { title, author: w.author })), ...(letters(title).includes(' ') ? by.get(`by ${letters(title)}`) ?? [] : [])])
    return found.find(everRead) ?? found[0]
  }
  return PRIZES.map((prize) => {
    const s: Standing = { prize, waiting: [], read: [], lacking: [] }
    for (const won of [...prize.of].reverse()) { const book = find(won); if (!book) s.lacking.push(won); else (everRead(book) ? s.read : s.waiting).push({ won, book }) }
    s.waiting.sort((a, b) => Number(statusOf(b.book) === 'reading') - Number(statusOf(a.book) === 'reading'))
    return s
  })
}
/** What a book has won, to say on its own page. */
export const wonBy = (all: Standing[], id: string): { prize: string; says: string }[] => all.flatMap((s) => [...s.read, ...s.waiting].filter((h) => h.book.id === id).map((h) => ({ prize: s.prize.id, says: `${s.prize.name}, ${h.won.year}` })))

/** A winner and where it is with you. What you're in the middle of, or put down, is on the Kobo and not read. */
export type Have = 'here' | 'read' | 'lacking'
export const HAVE: Record<Have, string> = { read: 'Read', here: 'On Kobo', lacking: 'Don’t have' }
export interface Entry { prize: Prize; won: Winner; have: Have; book?: Book }
export const entriesOf = (all: Standing[]): Entry[] => all.flatMap(({ prize, read, waiting, lacking }): Entry[] => [
  ...waiting.map((h): Entry => ({ prize, ...h, have: 'here' })), ...read.map((h): Entry => ({ prize, ...h, have: 'read' })), ...lacking.map((won): Entry => ({ prize, won, have: 'lacking' })),
])
export const tally = (of: Entry[]): Record<Have, number> => { const n = { here: 0, read: 0, lacking: 0 }; for (const e of of) n[e.have] += 1; return n }
export const wonWords = (e: Pick<Entry, 'prize' | 'won'>) => `Won the ${e.prize.name}, ${e.won.year}`
/** What each of your books has won, by its id. */
export const awards = (lib: Pick<Library, 'books'>): Map<string, { id: string; says: string }[]> => { const m = new Map<string, { id: string; says: string }[]>(); for (const s of standings(lib)) for (const h of [...s.read, ...s.waiting]) m.set(h.book.id, [...(m.get(h.book.id) ?? []), { id: s.prize.id, says: wonWords({ prize: s.prize, won: h.won }) }]); return m }
/** Other books of theirs you have: the one you loved, or liked, or read, or any. It is also how a winner under a name the app doesn't know is noticed. */
export function knownBy(lib: Pick<Library, 'books'>): (e: Entry) => { says: string; w: number } | undefined {
  const by = new Map<string, { b: Book; w: number }>()
  const w = (b: Book) => (statusOf(b) === 'dropped' ? 0 : b.mine.verdict === 'loved' ? 4 : b.mine.verdict === 'liked' ? 3 : b.mine.verdict === 'so-so' ? 0 : everRead(b) ? 2 : b.gone ? 0 : 1)
  for (const b of lib.books) if (!b.dropped) for (const n of b.author.split(', ').map(letters)) { const x = by.get(n); if (n && w(b) > 0 && (!x || w(b) > x.w)) by.set(n, { b, w: w(b) }) }
  return (e) => { const x = by.get(letters(e.won.author)); return x && x.b.id !== e.book?.id ? { says: `You ${['', 'have', 'read', 'liked', 'loved'][x.w]} ${x.b.title}`, w: x.w } : undefined }
}
const decade = (e: Entry) => String(Math.floor(e.won.year / 10) * 10)
export const decadesOf = (of: Entry[]): string[] => [...new Set(of.map(decade))].sort().reverse()
export interface PrizeLook { query: string; have: Have | ''; /** The id of one. */ prize: string; decade: string; order: 'new' | 'old' | 'author' | 'known' }
export const NO_PRIZE_LOOK: PrizeLook = { query: '', have: '', prize: '', decade: '', order: 'new' }
const last = (e: Entry) => surnames(e.won.author)[0] ?? ''
export function sift(of: Entry[], f: PrizeLook, known: (e: Entry) => { w: number } | undefined = () => undefined): Entry[] {
  const words = foldText(f.query).split(/\s+/).filter(Boolean)
  return of.filter((e) => (!f.have || e.have === f.have) && (!f.prize || e.prize.id === f.prize) && (!f.decade || decade(e) === f.decade)
    && (!words.length || ((hay) => words.every((w) => hay.includes(w)))(foldText(`${e.won.title} ${e.won.also ?? ''} ${e.won.author} ${e.won.year}`))))
    .sort((a, b) => (f.order === 'known' ? (known(b)?.w ?? 0) - (known(a)?.w ?? 0) || b.won.year - a.won.year : f.order === 'author' ? last(a).localeCompare(last(b)) : f.order === 'old' ? a.won.year - b.won.year : b.won.year - a.won.year) || a.won.title.localeCompare(b.won.title))
}
