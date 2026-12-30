/**
 * Books like one you liked. First those that wait on the Kobo, by what they are filed under; then, asked for, what Open
 * Library files under the same uncommon subjects. No model: two books are alike when the same few words describe both,
 * and those words are what is shown as the reason.
 */
import { authorTimes } from '../data/authors'
import type { Book, Library } from '../domain'
import { foldText } from '../../shared/text'
import { says } from './insights'
import { isSure, kindFrom, kindOf, whenOf } from './kinds'
import { nameKey } from './names'
import { bareOf, bareTitle, FIELDS, letters, MARC, sameWork, search, surnames, type Asking, type Doc, type Idea } from './openLibrary'
import { everRead, statusOf } from './shelf'

/** Said of half the library, or about the copy and not the book. */
const COMMON = /^(?:(?:non-?)?fiction|general|novels?|roman|literary|literature|classics?|classic literature|stories|short stories|books?|adult|adventure|adventure stories|drama|humou?r|essays?|biography|autobiography|history|psychology|philosophy|science|science fiction|fantasy|horror|horror tales|thrillers?|romance|mystery|poetry|suspense|politics|society|culture|art|music|nature|travel|life|love|death|dead|men|women|children|family|families|friendship|emotions|memory|man|people|social life and customs|social conditions|psychological aspects|history and criticism|criticism and interpretation|correspondence|quotations|self-help|treatment|medical|violence|city and town life|literary fiction|literary criticism|homes?|homes and haunts|manners and customs|psychological|psychological fiction|conduct of life|authors|authors, biography|family life|domestic fiction|cousins|cities and towns|philosophy, .*|biography .*|large print|popular works?|young adult.*|juvenile.*|children.*|school.*)$/
const COPY = /transl|language|large type|bestsell|best sell|reviewed|new york times|nyt|accessible|library|award|prize|edition|textbook|readers|ficcion|novela|roman |romans|literatur|philology|\bde\b|\bla\b|\bet\b|\bund\b|sociales|civilization$|in fiction$|fiction in|fiction, general|\d{3,}|[:=/]|, general$/
/** A country's fiction is an address, not a subject. */
const NATION = /^\p{L}+(?: \p{L}+)? (?:fiction|literature|authors|essays|poetry|drama|short stories|science fiction|novelists)$/u
/** "Iraq, fiction", "Life on other planets -- Fiction", "Fiction, war & military". */
const bareSubject = (s: string) => foldText(s).replace(/\s*(?:--|,)\s*(?:fiction|juvenile fiction|general)$/, '').replace(/^fiction, /, '').replace(/\s+/g, ' ').trim()
/** The few words that say what this book is about and most others aren't. */
export function about(subjects: readonly string[]): string[] {
  return [...new Set(subjects.filter((s) => s.length < 46).map(bareSubject))].filter((s) => s.length > 3 && !COMMON.test(s) && !COPY.test(s) && !NATION.test(s) && /^[\p{L}\p{N} ,.'’&()-]+$/u.test(s))
}
/** Two of what they share, and not one thing twice ("natural history" and "natural history, united states"). */
const named = (share: string[]) => share.filter((s, i) => !share.some((o, j) => j !== i && s.includes(o) && (s !== o || j < i))).slice(0, 2).join(' and ')
const aboutBook = (b: Book) => about([...(b.asked?.subjects ?? []), ...b.tags])
const TOLD = new Set(['Fiction', 'Short stories', 'Drama', 'Manga & comics'])

export interface Alike { book: Book; why: string }
/** On the Kobo and not begun: what shares its uncommon subjects, or else its genres and its time. */
export function likeHere(lib: Library, b: Book, n = 6): Alike[] {
  const [mine, k, w, known] = [new Set(aboutBook(b)), kindOf(b), whenOf(b), new Set(lib.books.filter((x) => everRead(x) || statusOf(x) === 'dropped').map(nameKey))]
  // A collection says you put them together yourself, unless it holds a good part of everything ("To read").
  const shelves = b.shelves.filter((s) => lib.books.filter((x) => x.shelves.includes(s)).length <= Math.max(6, lib.books.length / 5))
  return lib.books.flatMap((x) => {
    if (x.id === b.id || x.gone || x.dropped || statusOf(x) !== 'unread' || known.has(nameKey(x)) || nameKey(x) === nameKey(b)) return []
    // By the same hand is said elsewhere, under the author's own name.
    if (b.author && x.author === b.author) return []
    const [xk, xw] = [kindOf(x), whenOf(x)]
    const share = aboutBook(x).filter((s) => mine.has(s))
    // Literary says what neither of them is.
    const genres = xk.genres.filter((g) => k.genres.includes(g) && g !== 'Literary')
    const [form, time] = [!!k.type && xk.type === k.type, isSure(w) && isSure(xw) && w!.period === xw!.period]
    const shelf = x.shelves.find((s) => shelves.includes(s))
    if (!share.length && !shelf && !(genres.length && form)) return []
    const score = share.length * 2 + (shelf ? 1.5 : 0) + genres.length * 1.4 + (form ? 0.8 : 0) + (time ? 0.5 : 0) + (x.asked?.rating && (x.asked.raters ?? 0) >= 20 ? (x.asked.rating - 3.7) * 0.6 : 0)
    const why = share.length ? `Also about ${named(share)}` : genres.length ? `Also ${genres.slice(0, 2).map(says).join(' and ')}${time ? ', from the same period' : ''}` : `In your collection ${shelf} too`
    return [{ book: x, why, score }]
  }).sort((p, q) => q.score - p.score || p.book.title.localeCompare(q.book.title)).slice(0, n).map(({ book, why }) => ({ book, why }))
}

/** Enough readers to be worth looking for, and little enough to ask for in one go. */
const [RATERS, AT_ONCE] = [8, 100]
/** Books filed under what this one is about. One question, two where the first found next to nothing. */
export async function likeThis(b: Book, lib: Library, lang = 'en', how: Asking = {}): Promise<Idea[]> {
  const mine = aboutBook(b)
  const k = kindOf(b)
  const told = !!k.type && TOLD.has(k.type)
  const mineSet = new Set(mine)
  const young = k.genres.includes('Young readers')
  const names = new Set(surnames(b.author))
  const have = new Set(lib.books.filter((x) => !x.dropped).map((x) => bareOf(letters(bareTitle(x.title)))))
  const quote = (s: string) => `"${s.replace(/["\\]/g, '')}"`
  const ask = (subjects: string[], and: string[]) => search({ q: [`subject:(${subjects.map(quote).join(' OR ')})`, ...and, `ratings_count:[${RATERS} TO *]`, ...(young ? [] : ['NOT subject:"juvenile fiction"', 'NOT subject:"children\'s fiction"'])].join(' AND ').replace(/ AND NOT /g, ' NOT '), fields: `${FIELDS},cover_i,language`, limit: String(AT_ONCE), lang }, how)
  const seen = new Set<string>()
  const weigh = (docs: Doc[], few: boolean): (Idea & { score: number })[] => docs.flatMap((d) => {
    const ed = d.editions?.docs?.[0]
    const title = ((ed?.language?.includes(MARC[lang] ?? '') && ed.title) || d.title || '').replace(/\s*[([].*$|\. .{6,}$/, '')
    const author = d.author_name?.[0] ?? ''
    const life = authorTimes(author)
    const [t, other] = [title, d.title ?? ''].map((x) => bareOf(letters(bareTitle(x))))
    if (!t || !d.key || !author || (d.author_name?.length ?? 0) > 3 || have.has(t) || have.has(other) || seen.has(t) || sameWork({ title, author }, b)) return []
    if (d.language?.length && MARC[lang] && !d.language.includes(MARC[lang])) return []
    // By the same hand is said elsewhere (More by authors you enjoyed).
    if (surnames((d.author_name ?? []).join(', ')).some((n) => names.has(n))) return []
    if (/\b(collected|complete|selected|works|novels|box ?set|books? set|collection|omnibus)\b/.test(t)) return []
    const theirs = kindFrom(d.subject ?? [], 'EPUB')
    if (theirs.type && k.type && TOLD.has(theirs.type) !== told) return []
    const share = about(d.subject ?? []).filter((s) => mineSet.has(s))
    const genres = theirs.genres.filter((g) => k.genres.includes(g) && g !== 'Literary')
    // One word in common can be chance; two, or one and the genre, hardly are.
    if (share.length + genres.length < (few ? 1 : 2)) return []
    const [rating, raters] = [d.ratings_average ?? 0, d.ratings_count ?? 0]
    // A few raters pull an average up or down: it counts for more the more of them there are.
    const liked = ((rating * raters + 3.7 * 25) / (raters + 25) - 3.7) * 2.5
    seen.add(t)
    return [{ key: d.key, title, author, ...((d.edition_count ?? 0) >= 3 && d.first_publish_year && (!life || (d.first_publish_year >= life[0] - 2 && d.first_publish_year <= life[1] + 4)) ? { year: d.first_publish_year } : {}), ...(rating && raters >= 5 ? { rating: Math.round(rating * 10) / 10 } : {}), ...(d.cover_i ? { cover: d.cover_i } : {}), why: share.length ? `About ${named(share)}` : `Also ${genres.slice(0, 2).map(says).join(' and ')}`, score: share.length * 1.6 + genres.length * 0.7 + liked }]
  })
  let found = mine.length ? weigh(await ask(mine.slice(0, 10), []), false) : []
  if (found.length < 4 && k.genres.length) {
    // Little is known of what it is about: its genre, and what most readers thought well of.
    const plain = k.genres.filter((g) => g !== 'Literary').slice(0, 2).map((g) => foldText(g).split(' & ')[0])
    if (plain.length) found = [...found, ...weigh(await ask(plain, plain.length > 1 ? plain.map((g) => `subject:${quote(g)}`) : []), true).map((x) => ({ ...x, score: x.score - 1.5 }))]
  }
  const hands = new Map<string, number>()
  return found.sort((x, y) => y.score - x.score || x.title.localeCompare(y.title)).filter((x) => { const a = letters(x.author); const i = hands.get(a) ?? 0; hands.set(a, i + 1); return i < 1 }).slice(0, 9).map(({ score: _score, ...x }) => x)
}
