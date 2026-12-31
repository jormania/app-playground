import { chosen, date, fileUrl, names, text, title, wDate, wMulti, wNum, wRel, wSel, wText, wTick, wTitle, type Column, type Page, type Props, type Tables } from '../../shared/notionTables'
import { saidFrom, saidLine } from '../../collection/checks'
import { GENRES, PERIODS, TROUBLES, TYPES, type Book, type Chapter, type Fix, type Genre, type Mine, type Note, type Period, type Status, type Told, type Trouble, type Type, type Verdict, type Want } from '../domain'
import { fineOf, TROUBLE } from '../lib/checks'
import { makeFix } from '../lib/fixes'
import { isSure, kindOf, whenOf } from '../lib/kinds'
import { clean, dayOf } from '../lib/merge'
import { beganOn, pagesOf, STATUS_NAME, statusOf } from '../lib/shelf'

/**
 * The three databases in Notion, column by column. MARGINALIA.md shows them to a person; this is what is written
 * and read. Select names can't hold a comma, so none does.
 */
export type Which = 'books' | 'notes' | 'wants'
export const VERDICT_NAME: Record<Verdict, string> = { loved: 'Loved it', liked: 'Liked it', 'so-so': 'So-so' }
const PERIOD_NAMES = PERIODS.map((p) => p.name)
/** What you decided yourself, so that another device, or you in Notion, can tell it from what the app worked out. */
const BY_ME = ['Type', 'Genres', 'Year'] as const

const LOOKS = TROUBLES.map((t) => TROUBLE[t].filter)
const looksOf = (ns: string[]): Trouble[] => TROUBLES.filter((t) => ns.includes(TROUBLE[t].filter))

const books: Record<string, Column> = {
  Name: 'title', Author: 'rich_text', Status: { select: Object.values(STATUS_NAME) }, 'Read %': 'number', Type: { select: [...TYPES] }, Genres: { multi_select: [...GENRES] }, Period: { select: PERIOD_NAMES }, Year: 'number',
  Verdict: { select: Object.values(VERDICT_NAME) }, 'My note': 'rich_text', 'Read next': 'checkbox', Chapter: 'rich_text', 'Minutes read': 'number', Pages: 'number', Words: 'number', Series: 'rich_text', 'No. in series': 'number',
  Added: 'date', Started: 'date', Finished: 'date', 'Last read': 'date', 'On the Kobo': 'checkbox', 'Left on': 'date', Marked: 'number', Collections: 'rich_text', Language: 'rich_text', Publisher: 'rich_text', ISBN: 'rich_text', Format: 'rich_text', About: 'rich_text', 'How it begins': 'rich_text', Tags: 'rich_text',
  Contents: 'rich_text', 'Set by me': { multi_select: [...BY_ME] }, 'Needs a look': { multi_select: LOOKS }, 'Marked fine': { multi_select: LOOKS }, 'To fix': { multi_select: LOOKS }, 'Fix note': 'rich_text', 'To fix since': 'date', 'The skill says': 'rich_text', 'Fixed on': 'date', 'Open Library': 'rich_text', Cover: 'files', 'Kobo file': 'rich_text', 'App ID': 'rich_text',
}
const notes: Record<string, Column> = {
  Name: 'title', Passage: 'rich_text', 'My note': 'rich_text', 'Added later': 'rich_text', Book: { relation: 'books' }, Chapter: 'rich_text', 'At %': 'number', Marked: 'date', Star: 'checkbox', 'Gone from the Kobo': 'date', 'Book ID': 'rich_text', 'App ID': 'rich_text',
}
const wants: Record<string, Column> = {
  Name: 'title', Author: 'rich_text', Why: 'rich_text', Link: 'rich_text', Year: 'number', 'Wanted since': 'date', 'On the Kobo since': 'date', 'App ID': 'rich_text',
}
export const TABLES: Tables<Which> = {
  names: { books: 'Marginalia — Books', notes: 'Marginalia — Notes', wants: 'Marginalia — To find' }, columns: { books, notes, wants },
  colours: { [STATUS_NAME.reading]: 'red', [STATUS_NAME.unread]: 'gray', [STATUS_NAME.finished]: 'blue', [STATUS_NAME.dropped]: 'brown', [VERDICT_NAME.loved]: 'red' },
  which: (name) => (/to find/i.test(name) ? 'wants' : /notes/i.test(name) ? 'notes' : /books/i.test(name) ? 'books' : null),
}

const contents = (cs: Chapter[] = []) => cs.map((c) => `${(c.at * 100).toFixed(1)}% ${c.title.replace(/\s+/g, ' ')}`).join('\n')
const contentsFrom = (s: string): Chapter[] => s.split('\n').flatMap((l) => { const m = /^([\d.]+)% (.+)$/.exec(l); return m ? [{ at: Number(m[1]) / 100, title: m[2] }] : [] })
const askedLine = (b: Book) => (b.asked ? [b.asked.on, b.asked.key || (b.asked.unknown ? 'not listed' : 'not found'), b.asked.year ?? '', b.asked.rating ? `rated ${b.asked.rating} by ${b.asked.raters}` : '', b.asked.title ? `titled ${b.asked.title.replace(/\s+/g, ' ')}` : ''].filter((x) => x !== '').join(' ') : '')
/** "not known" is what an earlier version wrote, which asked in a way that missed many: those are asked about again. */
const askedFrom = (s: string): Book['asked'] => { const m = /^(\d{4}-\d\d-\d\d) (\/\S+|not found|not known|not listed)(?: (-?\d+))?(?: rated ([\d.]+) by (\d+))?(?: titled (.+))?$/.exec(s); return m ? clean({ on: m[1], key: m[2].startsWith('/') ? m[2] : undefined, unknown: m[2] === 'not listed' ? true as const : undefined, year: m[3] ? Number(m[3]) : undefined, rating: m[4] ? Number(m[4]) : undefined, raters: m[5] ? Number(m[5]) : undefined, title: m[6] }) : undefined }

/** With the hour where it is known, so that the phone too can tell which of two books read on one day was the last. */
const lastProp = (b: Book) => wDate(b.lastAt && dayOf(new Date(b.lastAt)) === b.lastRead ? b.lastAt : b.lastRead)
const lastFrom = (p: any): Pick<Book, 'lastRead' | 'lastAt'> => {
  const s = String(p?.date?.start ?? '')
  const d = s.includes('T') ? new Date(s) : null
  return d && !Number.isNaN(d.getTime()) ? { lastRead: dayOf(d), lastAt: d.toISOString() } : { lastRead: s.slice(0, 10) || undefined }
}

export const toldOf = (b: Book, looks: Trouble[] = []): Told => { const [k, w] = [kindOf(b), whenOf(b)]; return { type: k.type ?? '', genres: [...k.genres].sort().join('; '), year: w && isSure(w) && w.year !== undefined ? String(w.year) : '', looks: looks.join('; ') } }

/** What you say, and what it changes. Sent apart from the rest, so that neither device writes over the other's half. */
export const mineProps = (b: Book, looks: Trouble[] = []): Props => {
  const [k, w, f] = [kindOf(b), whenOf(b), b.mine.fix]
  const named = (ts: Trouble[]) => wMulti(ts.map((t) => TROUBLE[t].filter))
  return {
    Status: wSel(STATUS_NAME[statusOf(b)]), Verdict: wSel(b.mine.verdict ? VERDICT_NAME[b.mine.verdict] : ''), 'My note': wText(b.mine.note ?? ''), 'Read next': wTick(!!b.mine.next),
    Type: wSel(k.type ?? ''), Genres: wMulti(k.genres), Period: wSel(w && isSure(w) ? w.period : ''), Year: wNum(w && isSure(w) ? w.year ?? null : null),
    'Set by me': wMulti([b.mine.type && 'Type', b.mine.genres && 'Genres', b.mine.year !== undefined && 'Year'].filter((x): x is string => !!x)),
    'Needs a look': named(looks), 'Marked fine': named(fineOf(b)), 'To fix': named(f?.what ?? []), 'Fix note': wText(f?.note ?? ''), 'To fix since': wDate(f?.since), 'The skill says': wText(saidLine(f?.said)), 'Fixed on': wDate(f?.done),
  }
}
export const factProps = (b: Book, marked: number, looks: Trouble[] = []): Props => ({
  Name: wTitle(b.title), Author: wText(b.author), 'Read %': wNum(b.percent), Chapter: wText(b.chapter ?? ''), 'Minutes read': wNum(Math.round(b.secsRead / 60)), Pages: wNum(pagesOf(b) ?? null), Words: wNum(b.words ?? null),
  Series: wText(b.series ?? ''), 'No. in series': wNum(b.seriesNo ?? null), Added: wDate(b.added), Started: wDate(b.started), Finished: wDate(b.finished), 'Last read': lastProp(b), 'On the Kobo': wTick(!b.gone), 'Left on': wDate(b.gone), Marked: wNum(marked),
  Collections: wText(b.shelves.join('; ')), Language: wText(b.language ?? ''), Publisher: wText(b.publisher ?? ''), ISBN: wText(b.isbn ?? ''), Format: wText(b.format), About: wText((b.about ?? '').slice(0, 6000)), 'How it begins': wText(b.begins ?? ''), Tags: wText(b.tags.join('; ')), Contents: wText(contents(b.chapters)),
  'Open Library': wText(askedLine(b)), 'Kobo file': wText(b.kobo), 'App ID': wText(b.id),
  // These follow from the facts as well: a book is sorted by its tags, and its state is the Kobo's to say.
  ...((m) => ({ Status: m.Status, Type: m.Type, Genres: m.Genres, Period: m.Period, Year: m.Year, 'Needs a look': m['Needs a look'] }))(mineProps(b, looks)),
})
export const noteProps = (n: Note, bookRow: string | undefined): Props => ({
  Name: wTitle((n.text || n.said).replace(/\s+/g, ' ').slice(0, 90)), Passage: wText(n.text), 'My note': wText(n.said), 'Added later': wText(n.later ?? ''), ...(bookRow ? { Book: wRel([bookRow]) } : {}),
  Chapter: wText(n.chapter ?? ''), 'At %': wNum(n.at === undefined ? null : Math.round(n.at * 1000) / 10), Marked: wDate(n.on), Star: wTick(!!n.star), 'Gone from the Kobo': wDate(n.gone), 'Book ID': wText(n.book), 'App ID': wText(n.id),
})

const one = <T extends string>(of: readonly T[], x: string): T | undefined => of.find((o) => o === x)
const keyOf = <K extends string>(map: Record<K, string>, name: string): K | undefined => (Object.keys(map) as K[]).find((k) => map[k].toLowerCase() === name.toLowerCase())
const num = (p: any): number | undefined => (typeof p?.number === 'number' ? p.number : undefined)
const split = (s: string) => s.split('; ').filter(Boolean)

/** A row as this app has it, with what stands in it that you may have changed there. */
export interface BookRow { book: Book; coverUrl: string; shown: { status?: Status; type?: Type; genres: Genre[]; year?: number; period?: Period } }
/** Ticked in Notion by hand, it has no moment of its own; one that never changes will do. */
function fixFrom(p: Page['properties']): Fix | undefined {
  const [what, note, since] = [looksOf(names(p['To fix'])), text(p['Fix note']), new Date(String(p['To fix since']?.date?.start ?? ''))]
  if (!what.length && !note.trim()) return undefined
  return makeFix({ what, note, since: Number.isNaN(since.getTime()) ? '2000-01-01T00:00:00.000Z' : since.toISOString(), said: saidFrom(text(p['The skill says'])), done: date(p['Fixed on']) || undefined })
}
/** Null for a row the app didn't make. */
export function bookFromPage(page: Page): BookRow | null {
  const p = page.properties
  const id = text(p['App ID'])
  if (!id) return null
  const type = one(TYPES, chosen(p.Type))
  const genres = names(p.Genres).flatMap((g) => one(GENRES, g) ?? [])
  const [year, period, status] = [num(p.Year), one(PERIOD_NAMES, chosen(p.Period)), keyOf(STATUS_NAME, chosen(p.Status))]
  const set = names(p['Set by me'])
  const percent = num(p['Read %']) ?? 0
  const [fine, looks] = [looksOf(names(p['Marked fine'])), looksOf(names(p['Needs a look']))]
  const kobo = text(p['Kobo file'])
  const mine: Mine = clean({
    type: set.includes('Type') ? type : undefined, genres: set.includes('Genres') ? genres : undefined, year: set.includes('Year') ? year : undefined, verdict: keyOf(VERDICT_NAME, chosen(p.Verdict)), note: text(p['My note']) || undefined, next: p['Read next']?.checkbox || undefined, fine: fine.length ? fine : undefined, fix: fixFrom(p),
    // The Kobo's own finished book is at 100; one you read elsewhere isn't.
    status: status === 'dropped' ? 'dropped' as const : status === 'finished' && percent < 100 ? 'finished' as const : undefined,
  })
  const cover = fileUrl(p.Cover)
  return {
    coverUrl: cover, shown: { status, type, genres, year, period },
    book: clean({
      id, kobo, title: title(p.Name), author: text(p.Author), series: text(p.Series) || undefined, seriesNo: num(p['No. in series']), publisher: text(p.Publisher) || undefined, language: text(p.Language) || undefined, isbn: text(p.ISBN) || undefined, about: text(p.About) || undefined, begins: text(p['How it begins']) || undefined,
      format: text(p.Format) || 'EPUB', words: num(p.Words), pages: num(p.Words) ? undefined : num(p.Pages), status: percent >= 100 && status !== 'reading' && status !== 'dropped' ? 'finished' as const : percent > 0 || (status === 'reading') ? 'reading' as const : 'unread' as const, percent, chapter: text(p.Chapter) || undefined, chapters: contentsFrom(text(p.Contents)),
      secsRead: (num(p['Minutes read']) ?? 0) * 60, added: date(p.Added) || date(p['Last read']) || '2000-01-01', started: beganOn(date(p.Started) || undefined, lastFrom(p['Last read']).lastRead, (num(p['Minutes read']) ?? 0) * 60), finished: date(p.Finished) || undefined, ...lastFrom(p['Last read']), tags: split(text(p.Tags)), shelves: split(text(p.Collections)),
      asked: askedFrom(text(p['Open Library'])), mine, gone: p['On the Kobo']?.checkbox ? null : date(p['Left on']) || '2000-01-01', hasCover: !!cover, said: clean({ type, genres: genres.length ? genres : undefined, period, year, looks: looks.length ? looks : undefined }), notionId: page.id,
    }),
  }
}
export function noteFromPage(page: Page): Note | null {
  const p = page.properties
  const [id, book] = [text(p['App ID']), text(p['Book ID'])]
  if (!id || !book) return null
  const at = num(p['At %'])
  return clean({ id, book, text: text(p.Passage), said: text(p['My note']), later: text(p['Added later']) || undefined, chapter: text(p.Chapter) || undefined, at: at === undefined ? undefined : at / 100, on: date(p.Marked) || '2000-01-01', star: p.Star?.checkbox || undefined, gone: date(p['Gone from the Kobo']) || undefined, notionId: page.id })
}

export const wantProps = (w: Want): Props => ({ Name: wTitle(w.title), Author: wText(w.author), Why: wText(w.why ?? ''), Link: wText(w.link ?? ''), Year: wNum(w.year ?? null), 'Wanted since': wDate(w.on), 'On the Kobo since': wDate(w.found), 'App ID': wText(w.id) })
/** A row you typed in Notion yourself has no id yet, and gets one. */
export function wantFromPage(page: Page, today: string): Want | null {
  const p = page.properties
  const [id, name] = [text(p['App ID']), title(p.Name).trim()]
  if (!name) return null
  return clean({ id: id || `w${page.id.replace(/-/g, '')}`, title: name, author: text(p.Author), why: text(p.Why) || undefined, link: text(p.Link) || undefined, year: num(p.Year), on: date(p['Wanted since']) || today, found: date(p['On the Kobo since']) || undefined, notionId: page.id, unsent: id ? undefined : true as const })
}
