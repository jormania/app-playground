/**
 * What the skill is asked to put right: one job a book, kept with what you say of it (`mine.fix`), so it goes through
 * Notion to every device. The app only asks. The skill does the work in Calibre, and says how it went in a small file at
 * the top of Calibre's library, where the app looks anyway. MARGINALIA.md, "For the skill", has the forms of both: the
 * skill's script reads the message as it stands here, so a change of wording is a change there too.
 */
import type { Answer, How, Said } from '../../collection/checks'
import { list, plural } from '../../shared/words'
import { GENRES, TROUBLES, TYPES, type Book, type Fix, type Genre, type Library, type Mine, type Trouble, type Type } from '../domain'
import { around, HERE, openTroubles, TROUBLE, troubleOf, type Around } from './checks'

export const ANSWERS = 'marginalia.json'

/** `ready` for the skill; `refused`: it couldn't, and only you can say what now; `unseen`: done by its word, until the Kobo shows it. */
export type Stage = 'ready' | 'refused' | 'unseen' | 'done'
export const stageOf = (f: Fix): Stage => (f.done ? 'done' : !f.said ? 'ready' : f.said.how === 'done' ? 'unseen' : 'refused')
const second = (iso: string) => `${iso.slice(0, 19)}.000Z`
/** The keys stand in one order and the times are as Notion keeps them, as two devices compare what they have. */
export const makeFix = ({ what, note, since, said, done }: Fix): Fix => ({ what: TROUBLES.filter((t) => what.includes(t)), ...(note?.trim() ? { note: note.trim() } : {}), since: `${since.slice(0, 16)}:00.000Z`, ...(said ? { said: { how: said.how, at: second(said.at), text: said.text.trim() } } : {}), ...(done ? { done } : {}) })
export const jobsIn = (lib: Pick<Library, 'books'>, stage: Stage): (Book & { mine: Mine & { fix: Fix } })[] =>
  lib.books.filter((b): b is Book & { mine: Mine & { fix: Fix } } => !!b.mine.fix && !b.gone && !b.dropped && stageOf(b.mine.fix) === stage)
/** When it is asked: now, and never the same minute as the time before. */
export const askedAt = (now: Date, before?: Fix): string => new Date(Math.max(Math.floor(now.getTime() / 60_000), before ? Date.parse(before.since) / 60_000 + 1 : 0) * 60_000).toISOString()
/** What the skill's answer finds its way back by: the book, and which asking it was. */
export const refOf = (b: Pick<Book, 'id'>, f: Fix) => `${b.id}-${Math.round(Date.parse(f.since) / 60_000).toString(36)}`
/** What of a job is still wrong. */
export const leftOf = (b: Book, f: Fix, at: Around): Trouble[] => { const open = openTroubles(b, at); return f.what.filter((t) => open.includes(t)) }
export const jobWords = (f: Fix) => list(f.what.map((t) => TROUBLE[t].filter)) || 'Something you noticed'

/* ── the message ─────────────────────────────────────────────────────────── */
const flat = (s: string) => s.trim().replace(/\s*\n\s*/g, '. ').replace(/([.!?,;:])\. /g, '$1 ')
export interface Telling { library?: string; /** Calibre's own number of a book. */ record: (b: Book) => number | undefined; notes: (b: Book) => number; covers?: boolean }
function line(b: Book, f: Fix, at: Around, tell: Telling, twins: Book[]): string {
  const left = leftOf(b, f, at)
  // Everything may have come right since: then it is your note that is still to be done.
  const what = left.length ? left : f.what
  const n = tell.notes(b)
  const id = tell.record(b)
  return [
    `${b.title}`,
    b.author && `author: ${b.author}`,
    b.isbn && `isbn: ${b.isbn}`,
    id !== undefined && `calibre: ${id}`,
    b.uuid && `uuid: ${b.uuid}`,
    `format: ${b.format}`,
    what.length && `fix: ${what.join(', ')}`,
    ...what.map((t) => `${t}: ${troubleOf(b, t, at) ?? TROUBLE[t].wrong}`),
    ...(what.includes('twice') ? twins.map((x) => `copy: ${[x.format, tell.record(x) !== undefined && `calibre ${tell.record(x)}`, `${x.percent}% read`, plural(tell.notes(x), 'note')].filter(Boolean).join(', ')}`) : []),
    f.note && `note: ${flat(f.note)}`,
    // What would be lost if the copy on the Kobo were taken off to make room for a new one.
    (b.percent > 0 || n > 0) && `on the Kobo: ${b.percent}% read, ${plural(n, 'note')}`,
    `ref: ${refOf(b, f)}`,
  ].filter(Boolean).join('\n   ')
}
/** What to paste to the skill. It carries what is wrong and what you want, so the skill has nothing to scan. */
export function brief(lib: Pick<Library, 'books'>, tell: Telling): string {
  const jobs = jobsIn(lib, 'ready')
  const at = around(lib.books, tell.covers)
  const twins = (b: Book) => (at.twice.has(b.id) ? lib.books.filter((x) => x.id !== b.id && at.twice.has(x.id) && !x.gone && x.title.toLowerCase() === b.title.toLowerCase()) : [])
  const sort = jobs.some((b) => b.mine.fix.what.some((t) => HERE.has(t)))
  return [
    `Use the book-library skill for this. ${tell.library ? `My books are in Calibre, in the library “${tell.library}”.` : 'My books are in Calibre.'}`,
    'These are from Marginalia, which reads my Kobo. Look each thing up and say where you found it. Don’t guess: what you can’t confirm, leave as it is and tell me why.',
    '',
    ...jobs.map((b, i) => `${i + 1}. ${line(b, b.mine.fix, at, tell, twins(b))}`),
    '',
    ...(sort ? [`Forms: ${TYPES.join(' | ')}`, `Genres, up to three: ${GENRES.join(' | ')}`, 'The year is when the book was first written or published, not this edition’s.', ''] : []),
    ...(jobs.some((b) => b.mine.fix.what.includes('about')) ? ['Write descriptions in English, whatever language the book is in.', ''] : []),
    'Show me the changes before you make them. Tell me in one line each what was done, and which books I should send to the Kobo again.',
  ].join('\n')
}

/* ── the answer ──────────────────────────────────────────────────────────── */
/** What the skill found out that the app keeps: only what fits its own words. */
export function factsFrom(set: Record<string, unknown> | undefined): Pick<Mine, 'type' | 'genres' | 'year'> {
  if (!set) return {}
  const type = TYPES.find((t) => t === set.type) as Type | undefined
  const genres = Array.isArray(set.genres) ? GENRES.filter((g) => (set.genres as unknown[]).includes(g)).slice(0, 4) as Genre[] : []
  const year = typeof set.year === 'number' && Number.isInteger(set.year) && set.year > -3000 && set.year < 2200 ? set.year : undefined
  return { ...(type ? { type } : {}), ...(genres.length ? { genres } : {}), ...(year !== undefined ? { year } : {}) }
}
const tidy = (m: Mine): Mine => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined))
const same = (a: unknown, b: unknown) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b)
export interface News { book: Book; how: How }
/** Bring the answers in: each once, and only the last word on a job. */
export function takeAnswers<L extends Pick<Library, 'books'>>(lib: L, answers: Answer[]): { library: L; news: News[] } {
  const last = new Map<string, Answer>()
  for (const x of answers) if (!last.has(x.ref) || last.get(x.ref)!.at <= x.at) last.set(x.ref, x)
  const news: News[] = []
  const books = lib.books.map((b): Book => {
    const f = b.mine.fix
    const x = f && last.get(refOf(b, f))
    if (!x || b.dropped) return b
    const facts = factsFrom(x.set)
    const say = (fix: Fix, mine: Mine = b.mine): Book => {
      news.push({ book: b, how: x.how })
      return { ...b, mine: tidy({ ...mine, fix: makeFix(fix) }), unsent: { ...b.unsent, mine: true } }
    }
    if (x.how === 'open') {
      if (!f.said) return b
      // What it had filled in goes as well, where you haven't changed it since.
      const mine = { ...b.mine }
      for (const k of Object.keys(facts) as (keyof typeof facts)[]) if (same(mine[k], facts[k])) delete mine[k]
      return say({ ...f, said: undefined, done: undefined }, mine)
    }
    if (f.done || (f.said && f.said.at >= second(x.at))) return b
    const said: Said = { how: x.how === 'answer' ? 'done' : x.how, at: x.at, text: x.text }
    return say({ ...f, said }, { ...b.mine, ...facts })
  })
  return news.length ? { library: { ...lib, books }, news } : { library: lib, news }
}
/**
 * What has come right is done, whoever did it. Judged where the Kobo is read; elsewhere only what every device can see.
 * A job that was only a note is done by the skill's word: there is nothing to look at.
 */
export function settle<L extends Pick<Library, 'books' | 'reading'>>(lib: L, day: string, covers = true): { library: L; done: Book[] } {
  if (!lib.books.some((b) => b.mine.fix && !b.mine.fix.done)) return { library: lib, done: [] }
  const at = around(lib.books, covers)
  const done: Book[] = []
  const books = lib.books.map((b): Book => {
    const f = b.mine.fix
    if (!f || f.done || b.gone || b.dropped) return b
    // A file that hasn't been opened yet hasn't been seen to have a cover.
    const seen = !covers || b.bytes !== undefined || !f.what.some((t) => t === 'file' || t === 'cover')
    const right = f.what.length ? seen && (!!lib.reading || f.what.every((t) => HERE.has(t))) && !leftOf(b, f, at).length && (!f.note || f.said?.how === 'done') : f.said?.how === 'done'
    if (!right) return b
    const next: Book = { ...b, mine: { ...b.mine, fix: makeFix({ ...f, done: day }) }, unsent: { ...b.unsent, mine: true } }
    done.push(next)
    return next
  })
  return done.length ? { library: { ...lib, books }, done } : { library: lib, done }
}
const named = (bs: Book[]) => (bs.length < 4 ? list(bs.map((b) => b.title)) : plural(bs.length, 'book'))
/** Said once, when the answers come in. */
export function newsWords(news: News[]): string {
  const of = (...h: How[]) => news.filter((x) => h.includes(x.how)).map((x) => x.book)
  const [done, not, open] = [of('done', 'answer'), of('aside', 'files'), of('open')]
  return [done.length && `The skill did ${named(done)}.`, not.length && `The skill couldn’t do ${named(not)}. Your to-do list says why.`, open.length && `${named(open)} put back by undo.`].filter(Boolean).join(' ')
}
export const doneWords = (bs: Book[]) => `${named(bs)} ${bs.length === 1 ? 'is' : 'are'} all in order now.`
