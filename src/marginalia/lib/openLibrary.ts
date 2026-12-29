/**
 * Open Library (openlibrary.org, the Internet Archive's catalogue): when a work first came out, what it is filed
 * under, and what else its author wrote. Free, no key. It is told a title and an author, or an ISBN, and nothing
 * else; and only once you have pressed the button for it.
 */
import { normalizeIsbn } from '../../shared/bookCover'
import { foldText } from '../../shared/text'
import type { Asked, Book } from '../domain'

const SEARCH = 'https://openlibrary.org/search.json'
/** One at a time, with a breath between: it is a library, run on donations. */
export const BETWEEN = 400
export class Unreachable extends Error { constructor() { super('Open Library can’t be reached just now. What was found so far is kept.'); this.name = 'Unreachable' } }
export interface Asking { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; signal?: AbortSignal }

interface Doc { key?: string; title?: string; author_name?: string[]; first_publish_year?: number; subject?: string[]; number_of_pages_median?: number; edition_count?: number; ratings_average?: number; ratings_count?: number }

async function search(params: Record<string, string>, { fetch: f = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), signal }: Asking): Promise<Doc[]> {
  for (let n = 0; ; n++) {
    signal?.throwIfAborted()
    let res: Response | null = null
    try { res = await f(`${SEARCH}?${new URLSearchParams(params)}`, { signal }) } catch (e) { if (signal?.aborted) throw e }
    if (res?.ok) { const d = await res.json().catch(() => null) as { docs?: Doc[] } | null; return Array.isArray(d?.docs) ? d.docs : [] }
    if (n === 2 || (res && res.status !== 429 && res.status < 500)) throw new Unreachable()
    await wait(1500 * (n + 1))
  }
}
/** The title without what a shop adds to it: a subtitle, "(Penguin Classics)", "Book 2 of…". */
export const bareTitle = (t: string) => t.replace(/\s*[([].*$/, '').replace(/\s*[:;–—]\s.*$/, '').replace(/:\s*.*$/, '').trim() || t
const letters = (s: string) => foldText(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const surnames = (a: string) => a.split(', ').flatMap((x) => letters(x).split(' ').slice(-1)).filter((x) => x.length > 1)
/** Is it the same book? The title has to agree, and somebody's surname, or it is another *Meditations*. */
type Named = Pick<Book, 'title' | 'author'>
const isIt = (d: Doc, b: Named) => sameWork({ title: d.title ?? '', author: (d.author_name ?? []).join(', ') }, b)
export function sameWork(a: Named, b: Named): boolean {
  const [mine, theirs] = [letters(bareTitle(b.title)), letters(bareTitle(a.title))]
  const title = !!mine && !!theirs && (mine === theirs || (Math.min(mine.length, theirs.length) > 5 && (mine.startsWith(theirs) || theirs.startsWith(mine))))
  const names = surnames(b.author)
  const have = letters(a.author).split(' ')
  return title && (!names.length || !have[0] || names.some((n) => have.includes(n)))
}
const FIELDS = 'key,title,author_name,first_publish_year,subject,number_of_pages_median,edition_count,ratings_average,ratings_count'
export async function askAbout(b: Pick<Book, 'title' | 'author' | 'isbn'>, on: string, how: Asking = {}): Promise<Asked> {
  const isbn = normalizeIsbn(b.isbn)
  let docs = isbn ? (await search({ q: `isbn:${isbn}`, fields: FIELDS, limit: '3' }, how)) : []
  // An ISBN is exact, but the wrong one can stand in a file: the author still has to agree.
  const names = surnames(b.author)
  docs = docs.filter((d) => !names.length || names.some((n) => letters((d.author_name ?? []).join(' ')).split(' ').includes(n)))
  if (!docs.length && b.title) docs = (await search({ title: bareTitle(b.title), ...(b.author ? { author: b.author.split(', ')[0] } : {}), fields: FIELDS, limit: '8' }, how)).filter((d) => isIt(d, b))
  if (!docs.length) return { on }
  // Of several entries for one work, the one with the most editions is the work itself.
  const best = [...docs].sort((x, y) => (y.edition_count ?? 0) - (x.edition_count ?? 0))[0]
  const years = docs.map((d) => d.first_publish_year).filter((y): y is number => typeof y === 'number' && y > -3000 && y < 2200)
  const rating = best.ratings_average
  return {
    on, ...(typeof rating === 'number' && rating >= 1 && rating <= 5 && best.ratings_count ? { rating: Math.round(rating * 10) / 10, raters: best.ratings_count } : {}), key: String(best.key ?? ''), ...(years.length ? { year: Math.min(...years) } : {}), ...(best.number_of_pages_median ? { pages: best.number_of_pages_median } : {}),
    subjects: (best.subject ?? []).filter((s) => typeof s === 'string' && s.length < 60 && !/^(nyt:|award:|collectionid|open_syllabus|series:|accessible|protected daisy|in library|large type|reading level|overdrive)/i.test(s)).slice(0, 40),
  }
}
export interface Idea { key: string; title: string; author: string; year?: number; rating?: number }
/** What else an author wrote that you haven't got, the most printed first. */
export async function moreBy(author: string, have: string[], how: Asking = {}): Promise<Idea[]> {
  const docs = await search({ author, fields: FIELDS, limit: '40', sort: 'editions' }, how)
  const mine = new Set(have.map((t) => letters(bareTitle(t))))
  const [name] = surnames(author)
  const seen = new Set<string>()
  return docs.flatMap((d): Idea[] => {
    const t = letters(bareTitle(d.title ?? ''))
    if (!t || !d.key || mine.has(t) || seen.has(t) || !(d.author_name ?? []).some((a) => letters(a).split(' ').includes(name)) || /\b(collected|complete|selected|works|novels|box ?set|collection|omnibus|stories of)\b/.test(t)) return []
    // The same book under a longer name.
    if ([...mine, ...seen].some((m) => m.length > 5 && (t.startsWith(`${m} `) || m.startsWith(`${t} `)))) return []
    seen.add(t)
    return [{ key: d.key, title: d.title!, author, year: d.first_publish_year, ...(d.ratings_average && (d.ratings_count ?? 0) >= 5 ? { rating: Math.round(d.ratings_average * 10) / 10 } : {}) }]
  })
}
