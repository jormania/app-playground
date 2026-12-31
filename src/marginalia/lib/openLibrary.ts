/**
 * Open Library (openlibrary.org, the Internet Archive's catalogue): when a work first came out, what it is filed
 * under, and what else its author wrote. Free, no key. It is told a title and an author, or an ISBN, and nothing
 * else (and, for what else an author wrote, the language you read in); and only once you have pressed the button for it.
 *
 * It files a work under its first title, in its own script: *Invisible Cities* is *Le città invisibili*, and Murakami is
 * 村上春樹. Asked by title alone it answers with stray copies of the translation, dated by the edition. So the question
 * is free text, which also searches editions, and the answer is matched on the edition's title and the author's other names.
 */
import { normalizeIsbn } from '../../shared/bookCover'
import { foldText } from '../../shared/text'
import type { Asked, Book } from '../domain'

const SEARCH = 'https://openlibrary.org/search.json'
const PEOPLE = 'https://openlibrary.org/search/authors.json'
/** One at a time, with a breath between: it is a library, run on donations. */
export const BETWEEN = 400
/** A question that is left hanging is as good as none. */
const PATIENCE = 20_000
const PAUSES = [1500, 4000]
/** It isn't answering anybody just now: later it may. */
export class Unreachable extends Error { constructor() { super('Can’t reach Open Library right now. What it found so far is saved.'); this.name = 'Unreachable' } }
/** It answers, but not this question: asking it again changes nothing. */
export class Refused extends Error { constructor() { super('Open Library couldn’t look this one up.'); this.name = 'Refused' } }
export interface Asking { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; signal?: AbortSignal; /** It is slow, or asks us to wait: we do, and ask again. */ onBusy?: () => void }

/** A pause that Stop ends at once. */
async function pause(ms: number, { wait = (n) => new Promise((r) => setTimeout(r, n)), signal }: Asking) {
  signal?.throwIfAborted()
  let end = () => {}
  await Promise.race([wait(ms), new Promise<void>((r) => { end = r; signal?.addEventListener('abort', end, { once: true }) })])
  signal?.removeEventListener('abort', end)
  signal?.throwIfAborted()
}
/**
 * One after the other, each kept by `ask` as it comes. One that gets no answer waits for a second round, so a single book
 * can't hold up the rest. Three in a row, and the library itself is down. Gives back those that got no answer at all.
 * `ask` says false when it didn't have to ask.
 */
export async function askEach<T>(of: T[], ask: (x: T, how: Asking) => Promise<boolean>, how: Asking): Promise<T[]> {
  const skipped: T[] = []
  let [answered, row] = [0, 0]
  const round = async (some: T[], late: T[]) => {
    for (const [i, x] of some.entries()) {
      how.signal?.throwIfAborted()
      let sent = true
      try { sent = await ask(x, how); if (sent) { answered += 1; row = 0 } } catch (e) {
        how.signal?.throwIfAborted()
        if (e instanceof Refused) { skipped.push(x); row = 0 } else if (e instanceof Unreachable && ++row < 3 && of.length > 1) late.push(x)
        else throw e
      }
      if (sent && i < some.length - 1) await pause(BETWEEN, how)
    }
  }
  const late: T[] = []
  await round(of, late)
  if (late.length) {
    if (!answered && !skipped.length) throw new Unreachable()
    await pause(BETWEEN, how)
    row = 0
    await round(late, skipped)
  }
  return skipped
}

export interface Doc { key?: string; title?: string; author_name?: string[]; author_key?: string[]; isbn?: string[]; author_alternative_name?: string[]; editions?: { docs?: { title?: string; language?: string[] }[] }; first_publish_year?: number; subject?: string[]; number_of_pages_median?: number; edition_count?: number; cover_i?: number; language?: string[]; ratings_average?: number; ratings_count?: number }

/** People, and not books. */
export const searchPeople = (name: string, how: Asking): Promise<Person[]> => search({ q: name, limit: '10' }, how, PEOPLE) as Promise<Person[]>
export interface Person { key?: string; name?: string; birth_date?: string; death_date?: string; work_count?: number }
export async function search(params: Record<string, string>, how: Asking, at = SEARCH): Promise<Doc[]> {
  const { fetch: f = fetch, signal, onBusy } = how
  for (let n = 0; ; n++) {
    signal?.throwIfAborted()
    const one = new AbortController()
    const give = () => one.abort()
    signal?.addEventListener('abort', give, { once: true })
    const slow = setTimeout(give, PATIENCE)
    let status = 0
    let ask = 0
    try {
      const res = await f(`${at}?${new URLSearchParams(params)}`, { signal: one.signal })
      status = res.status
      ask = Number(res.headers.get('Retry-After')) || 0
      // An answer cut off halfway, or an error page sent as an answer, says nothing about the book.
      if (res.ok) { const d = await res.json() as { docs?: Doc[] } | null; if (Array.isArray(d?.docs)) return d.docs }
    } catch { /* no line, too slow, or half an answer: asked again */ } finally { clearTimeout(slow); signal?.removeEventListener('abort', give) }
    signal?.throwIfAborted()
    if ([400, 404, 413, 414, 422].includes(status)) throw new Refused()
    // Told to stay away, asking again is rude.
    if (n === PAUSES.length || (status >= 400 && status < 500 && status !== 429 && status !== 408)) throw new Unreachable()
    onBusy?.()
    await pause(Math.max(PAUSES[n], Math.min(ask, 60) * 1000), how)
  }
}
/** "Gyo, Deluxe Edition": a catalogue files the work, and the words find nothing. */
const EDITION = /[\s,:–—-]+(?:the )?(?:(?:complete|deluxe|special|revised|expanded|illustrated|annotated|collector['’]?s|anniversary|\d+(?:st|nd|rd|th)|new|second|third)\s+)+edition\b/i
/** The title without what a shop adds to it: a subtitle, "(Penguin Classics)", "Book 2 of…". */
export const bareTitle = (t: string) => t.replace(EDITION, '').replace(/\s*[([].*$/, '').replace(/\s*[:;–—]\s.*$/, '').replace(/:\s*.*$/, '').trim() || t
/** "Gravity's" is asked for as "gravitys": the lone "s" that is left otherwise finds nothing. */
export const letters = (s: string) => foldText(s).replace(/(\p{L})['’ʼ]s\b/gu, '$1s').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** What some put round a name: "M.D. Gabor Maté", "Dr. Oliver Sacks". */
const plainName = (a: string) => a.replace(/(^|[\s,])(?:dr|prof|sir|dame|m\.? ?d|ph\.? ?d|md|phd)\.?(?=[\s,]|$)/gi, '$1').replace(/^[\s,]+|[\s,]+$/g, '').replace(/ +/g, ' ') || a
export const surnames = (a: string) => plainName(a).split(', ').flatMap((x) => letters(x).split(' ').slice(-1)).filter((x) => x.length > 1 && !/^(jr|sr|ii|iii|phd|md)$/.test(x))
/** Is it the same book? The title has to agree, and somebody's surname, or it is another *Meditations*. */
type Named = Pick<Book, 'title' | 'author'>
const namesOf = (d: Doc) => [...(d.author_name ?? []), ...(d.author_name?.length ? d.author_alternative_name ?? [] : [])].join(', ')
const isIt = (d: Doc, b: Named, close = false) => [d.title, d.editions?.docs?.[0]?.title].some((title) => title && sameWork({ title, author: namesOf(d) }, b, close))
const mostEditions = (docs: Doc[]) => [...docs].sort((x, y) => (y.edition_count ?? 0) - (x.edition_count ?? 0))[0]
/** Its entries. Where the one with the most editions has the very title, a longer title is a sequel (*Foundation and Empire*); where it hasn't, that is how the work is known (*Don Quixote de la Mancha*). */
const itself = (docs: Doc[], b: Named) => { const near = docs.filter((d) => isIt(d, b, true)); return near.length && isIt(mostEditions(near), b) ? near.filter((d) => isIt(d, b)) : near }
/** "Vol. 3", "Book Two": which one of several it is. In brackets it only places a title that has a name of its own. */
const VOLUME = /[\s,:;–—-]*\b(?:vol(?:ume|umul)?|book|part|partea|tome|tomul|cartea)\b\.?\s*(\d+|[ivx]+|one|two|three|four|five|six|seven)\b/i
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii']
const volumeOf = (t: string) => { const v = VOLUME.exec(t)?.[1].toLowerCase(); return v === undefined ? undefined : /^\d/.test(v) ? Number(v) : Math.max(WORDS.indexOf(v), ROMAN.indexOf(v)) }
/** A second title of the same work, joined with an "or": *Frankenstein; or, The Modern Prometheus*. */
const orElse = (t: string) => t.replace(/\s((or|sau|ou|oder|ossia|and other)\s.*|a novel|a novella|a memoir|roman)$/, '')
/** A catalogue may file it with or without its article: *(The) Good Enough Parent*. */
export const bareOf = (t: string) => t.replace(/^(the|an?) (?=\S)/, '')
/** A catalogue's own slip, where the author agrees: *Primeval and Others Times*. */
const slip = (t: string) => t.replace(/(\p{L}{3,})s\b/gu, '$1')
/** What stands after the colon, unless it speaks of the edition. */
const subtitle = (t: string) => { const s = letters(/[:;–—]\s*(.+)$/.exec(t)?.[1] ?? ''); return /\b(edition|annotated|novel|novella|classics?|illustrated|memoir|stories|poems|translat\w+|unabridged|complete)\b|^(or|sau)\b/.test(s) ? '' : s }
/** What a book is, whatever its file calls it: under its own title, under what stands after a colon (*Wolf Hall: Bring Up the Bodies*), or, translated, under the work's own. */
export const tailOf = (title: string) => bareOf(subtitle(title.replace(/\s*[([].*$/, '').trim() || title))
export const isWork = (b: Named & Pick<Book, 'asked'>, w: Named): boolean => sameWork(b, w) || (!!tailOf(b.title) && sameWork({ title: tailOf(b.title), author: b.author }, w)) || (!!b.asked?.title && sameWork({ title: b.asked.title, author: b.author }, w))
/** `close` takes a title that goes on after the other as well, for a search that found nothing better. */
export function sameWork(a: Named, b: Named, close = false): boolean {
  const open = [a.title, b.title].map((t) => t.replace(/\s*[([].*$/, '').trim() || t)
  const [one, two] = open.map((t) => t.replace(VOLUME, '').trim() || t)
  const [mine, theirs] = [one, two].map((t) => bareOf(letters(bareTitle(t))))
  // A sequel can begin with the whole of the title before it (Foundation and Empire): nothing less than the same title will do.
  const [subA, subB] = [subtitle(one), subtitle(two)]
  // Volumes: both said, or one said outside brackets, where saying none means the first.
  const [inA, inB] = open.map(volumeOf)
  const [anyA, anyB] = [volumeOf(a.title), volumeOf(b.title)]
  const volume = anyA !== undefined && anyB !== undefined ? anyA === anyB : (inA ?? 1) === (inB ?? 1)
  const begins = close && Math.min(mine.length, theirs.length) > 5 && (mine.startsWith(`${theirs} `) || theirs.startsWith(`${mine} `))
  const title = !!mine && !!theirs && (begins || mine === theirs || (!!surnames(b.author).length && slip(mine) === slip(theirs)) || orElse(mine) === theirs || mine === orElse(theirs)) && volume && (!subA || !subB || subA === subB || subA.startsWith(`${subB} `) || subB.startsWith(`${subA} `))
  const names = surnames(b.author)
  const have = letters(a.author).split(' ')
  return title && (!names.length || !have[0] || names.some((n) => have.includes(n)))
}
/** Without its article, which the catalogue may not have, and then nothing is found at all. */
const question = (b: Named) => `${bareOf(letters(bareTitle(b.title)))} ${letters(plainName(b.author).split(', ')[0])}`.trim()
/** Below this many editions, the year is an edition's and no proof of when the work first came out. */
const ENOUGH = 3
export const FIELDS = 'key,title,author_name,author_alternative_name,editions,editions.title,editions.language,first_publish_year,subject,number_of_pages_median,edition_count,ratings_average,ratings_count'
export async function askAbout(b: Pick<Book, 'title' | 'author' | 'isbn'>, on: string, how: Asking = {}): Promise<Asked> {
  const isbn = normalizeIsbn(b.isbn)
  let docs = isbn ? (await search({ q: `isbn:${isbn}`, fields: FIELDS, limit: '3' }, how)) : []
  // An ISBN is exact, but the wrong one can stand in a file: the author still has to agree.
  const names = surnames(b.author)
  const byIsbn = docs.filter((d) => !names.length || names.some((n) => letters(namesOf(d)).split(' ').includes(n)))
  // So does the title, or it may be another book by the same hand. Where nothing answers to the title, the ISBN is believed after all: a translation can go by any name.
  docs = itself(byIsbn, b)
  if (!docs.length && b.title) docs = itself(await search({ q: question(b), fields: FIELDS, limit: '8' }, how), b)
  if (!docs.length) docs = byIsbn
  if (!docs.length) return { on, unknown: true }
  // Of several entries for one work, the one with the most editions is the work itself.
  const best = mostEditions(docs)
  const years = docs.filter((d) => (d.edition_count ?? 0) >= ENOUGH).map((d) => d.first_publish_year).filter((y): y is number => typeof y === 'number' && y > -3000 && y < 2200)
  const rating = best.ratings_average
  return {
    on, ...(best.title && !sameWork({ title: best.title, author: b.author }, b) ? { title: best.title } : {}), ...(typeof rating === 'number' && rating >= 1 && rating <= 5 && best.ratings_count ? { rating: Math.round(rating * 10) / 10, raters: best.ratings_count } : {}), ...(best.key ? { key: String(best.key) } : { unknown: true as const }), ...(years.length ? { year: Math.min(...years) } : {}), ...(best.number_of_pages_median ? { pages: best.number_of_pages_median } : {}),
    subjects: (best.subject ?? []).filter((s) => typeof s === 'string' && s.length < 60 && !/^(nyt:|award:|collectionid|open_syllabus|series:|accessible|protected daisy|in library|large type|reading level|overdrive)/i.test(s)).slice(0, 40),
  }
}
/** Asked, and really answered. */
export const answered = (a: Asked | undefined): boolean => !!a && (!!a.key || !!a.unknown)
/** It didn't know the book, or not since when it exists. The catalogue grows, so after half a year it is asked again. */
export const askAgain = (a: Asked | undefined, today: string): boolean => !!a && answered(a) && (!!a.unknown || a.year === undefined) && (Date.parse(today) - Date.parse(a.on)) / 86_400_000 > 180
/** The library's own codes for languages. */
export const MARC: Record<string, string> = { en: 'eng', ro: 'rum', fr: 'fre', de: 'ger', es: 'spa', it: 'ita', pt: 'por', nl: 'dut', ru: 'rus', ja: 'jpn', pl: 'pol', hu: 'hun', el: 'gre', la: 'lat' }
export interface Idea { key: string; title: string; author: string; year?: number; rating?: number; /** The number of its picture. */ cover?: number; /** Why it is here, in a few words. */ why?: string; /** The day it was first heard of, for one that is new. */ since?: string }
export const ideaCover = (i: Idea) => (i.cover ? `https://covers.openlibrary.org/b/id/${i.cover}-M.jpg` : null)
/**
 * The same person, and not somebody who shares a surname: Edward Ashton is neither Clark Ashton Smith nor Edward Ashton
 * Merritt. Initials may be there or not, as in Ursula (K.) Le Guin.
 */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => letters(s.replace(/\(.*?\)/g, ' ')).split(' ').filter(Boolean))
  const long = (p: string[]) => p.filter((w) => w.length > 1).sort().join(' ')
  if (!x.length || !y.length || long(x) !== long(y)) return false
  // A surname alone, with initials, has to have the same ones.
  const first = (p: string[]) => p.filter((w) => w.length === 1).sort().join('')
  return x.filter((w) => w.length > 1).length > 1 || first(x) === first(y)
}
/** What else an author wrote that you haven't got, the most printed first. */
export async function moreBy(author: string, have: { title: string; key?: string }[], lang = 'en', how: Asking = {}): Promise<Idea[]> {
  const docs = await search({ author, fields: `${FIELDS},cover_i,language`, limit: '60', sort: 'editions', lang }, how)
  const mine = new Set(have.map((b) => letters(bareTitle(b.title))))
  const keys = new Set(have.map((b) => b.key).filter(Boolean))
  const seen = new Set<string>()
  return docs.flatMap((d): Idea[] => {
    // By the name it has in your language, where there is such an edition.
    const ed = d.editions?.docs?.[0]
    const title = (ed?.language?.includes(MARC[lang] ?? '') && ed.title) || d.title || ''
    const [t, other] = [letters(bareTitle(title)), letters(bareTitle(d.title ?? ''))]
    // One of many in an anthology, a stray copy nobody rated, or in another language only.
    if ((d.author_name?.length ?? 0) > 3 || ((d.edition_count ?? 2) < 2 && !d.ratings_count) || (d.language?.length && MARC[lang] && !d.language.includes(MARC[lang]))) return []
    if (!t || !d.key || keys.has(d.key) || mine.has(t) || mine.has(other) || seen.has(t) || ![...(d.author_name ?? []), ...(d.author_alternative_name ?? [])].some((n) => sameName(n, author)) || /\b(collected|complete|selected|works|novels|box ?set|books? set|collection|omnibus|stories of)\b/.test(t)) return []
    // The same book under a longer name.
    if ([...mine, ...seen].some((m) => m.length > 5 && (t.startsWith(`${m} `) || m.startsWith(`${t} `)))) return []
    seen.add(t)
    return [{ key: d.key, title, author, ...((d.edition_count ?? 0) >= ENOUGH ? { year: d.first_publish_year } : {}), ...(d.ratings_average && (d.ratings_count ?? 0) >= 5 ? { rating: Math.round(d.ratings_average * 10) / 10 } : {}), ...(d.cover_i ? { cover: d.cover_i } : {}) }]
  })
}
