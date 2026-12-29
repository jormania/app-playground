/** Passages that come back: one a day, what you marked this month in other years, and two books that say the same words. */
import { buildIndex, echoesInSlices, terms, type Connectable } from '../../shared/connections'
import type { Library, Note } from '../domain'
import { passageOf } from './shelf'

/** The day's passage, and with `turn` the ones after it: never the same one twice running, where there is another. */
export function another(notes: Note[], day: string, turn: number): Note | null {
  let now = passageOf(notes, day)
  for (let i = 1; i <= turn && now; i++) { const last = now.id; now = passageOf(notes.filter((n) => n.id !== last), `${day} ${i}`) ?? now }
  return now
}
/** What you marked in this month of earlier years, the latest year first. */
export function thisMonth(notes: Note[], today: string): { year: string; notes: Note[] }[] {
  const by = new Map<string, Note[]>()
  for (const n of notes) if (n.text && n.on.slice(5, 7) === today.slice(5, 7) && n.on.slice(0, 4) < today.slice(0, 4)) by.set(n.on.slice(0, 4), [...(by.get(n.on.slice(0, 4)) ?? []), n])
  return [...by].sort((a, b) => b[0].localeCompare(a[0])).map(([year, ns]) => ({ year, notes: ns.sort((a, b) => a.on.localeCompare(b.on)) }))
}

export interface Meeting { one: Note; other: Note; /** The words both have, as the first of them writes them. */ words: string[] }
/** As it is written in the text, where the comparing folds capitals, accents and plurals away. */
const asWritten = (text: string, word: string) => text.match(/[\p{L}\p{M}'’]+/gu)?.find((w) => terms(w)[0] === word)?.toLocaleLowerCase() ?? word
/** Passages this short share a word by accident. */
const ENOUGH = 40
/** How alike two have to be. High on purpose: a pair with nothing in common makes the good ones look like chance too. */
const ALIKE = 0.4
/** Pairs from different books that share words which are rare in everything you marked. Null when stopped. */
export async function meetings(lib: Library, signal?: { aborted: boolean }): Promise<Meeting[] | null> {
  const books = new Set(lib.books.filter((b) => !b.dropped).map((b) => b.id))
  const notes = lib.notes.filter((n) => n.text.length >= ENOUGH && books.has(n.book))
  const by = new Map(notes.map((n) => [n.id, n]))
  const index = buildIndex(notes.map((n): Connectable => ({ id: n.id, date: n.on, entry: n.text })), { days: false })
  const pairs = await echoesInSlices(index, { minGapDays: 0, limit: 8, least: ALIKE, may: (a, b) => by.get(a.id)!.book !== by.get(b.id)!.book, signal })
  return pairs && pairs.map(({ older, newer, reasons }) => {
    const [one, other] = [by.get(older.id)!, by.get(newer.id)!]
    return { one, other, words: reasons.flatMap((r) => (r.kind === 'words' ? r.values : [])).map((w) => asWritten(one.text, w)) }
  })
}
