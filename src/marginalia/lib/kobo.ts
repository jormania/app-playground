/**
 * The whole library in a `KoboReader.sqlite`: books with how far you are, what you marked, your collections.
 *
 * Kobo's schema is nobody's public API (src/shared/kobo/sqlite.ts), so every column is asked for before it is
 * used, and each has something to fall back on. Only two are needed: a book's ContentID and its Title.
 *
 * Left out: articles from Pocket, previews, books that are only offered or in the cloud, marks you deleted.
 */
import type { Database } from 'sql.js'
import { normalizeIsbn } from '../../shared/bookCover'
import { koboDay, KoboParseError, openKobo, rowsOf, tableColumns } from '../../shared/kobo/sqlite'

export interface KoboBook {
  id: string; title: string; author: string; series?: string; seriesNo?: number; publisher?: string; language?: string; isbn?: string; about?: string
  format: string; status: 'unread' | 'reading' | 'finished'; percent: number; secsRead: number
  /** Kobo's place in the book: a chapter's ContentID, or a path inside the file. */
  bookmark?: string
  added?: string; started?: string; finished?: string; lastRead?: string
  /** The moment, where the Kobo wrote one. */
  lastAt?: string
  imageId?: string; shelves: string[]
  chapters: { file: string; title: string; at?: number }[]
}
export interface KoboNote { id: string; book: string; chapterId: string; text: string; said: string; on?: string; progress?: number }
export interface KoboLibrary { books: KoboBook[]; notes: KoboNote[]; /** The list of marks isn't there, or is in a form the app doesn't know: `notes` says nothing then. */ unmarked?: true }

const str = (x: unknown) => String(x ?? '').trim()
const num = (x: unknown): number | undefined => { const n = typeof x === 'number' ? x : x === null || x === undefined || x === '' ? NaN : Number(x); return Number.isFinite(n) ? n : undefined }
const yes = (x: unknown) => x === 1 || x === '1' || String(x).toLowerCase() === 'true'
/** The day by your own clock, where the Kobo says in which zone it wrote (a Z, or an offset): half past midnight here is still yesterday in its Z. */
const dayIn = (x: unknown): string | null => {
  const day = koboDay(x)
  if (!day || !/T\d\d:\d\d.*(Z|[+-]\d\d:?\d\d)$/.test(String(x)) || /T00:00:00(\.0+)?Z$/.test(String(x))) return day
  const d = new Date(String(x))
  return Number.isNaN(d.getTime()) ? day : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const momentIn = (x: unknown): string | undefined => {
  if (!dayIn(x) || !/T\d\d:\d\d/.test(String(x)) || /T00:00:00(\.0+)?Z$/.test(String(x))) return undefined
  const d = new Date(String(x))
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}
const some = <T extends string>(x: T): T | undefined => x || undefined

const FORMATS: [RegExp, string][] = [[/\.kepub(\.epub)?$/i, 'EPUB'], [/\.epub$/i, 'EPUB'], [/\.cb[zr7]$/i, 'Comic'], [/\.pdf$/i, 'PDF'], [/\.(mobi|azw3?)$/i, 'MOBI'], [/\.txt$/i, 'TXT'], [/\.html?$/i, 'HTML'], [/\.rtf$/i, 'RTF']]
/** By the file's name, and for a book from the shop, which has none, by its type. */
export function formatOf(id: string, mime = ''): string {
  for (const [r, name] of FORMATS) if (r.test(id)) return name
  if (/x-cb[rz7]|comic/i.test(mime)) return 'Comic'
  if (/pdf/i.test(mime)) return 'PDF'
  return 'EPUB'
}
export const isComic = (format: string) => format === 'Comic'

/** The file a place in a book points into, without where in it: `…!!OEBPS/c3.xhtml#kobo.12.1`, `…#(4)OEBPS/c3.xhtml#p2`, `OEBPS/c3.xhtml`. */
export function fileIn(place: string, book = ''): string {
  let s = book && place.startsWith(book) ? place.slice(book.length) : place.replace(/^file:.*?(?=!!|#\(\d+\))/, '')
  s = s.replace(/^!+/, '').replace(/^#\(\d+\)/, '')
  // In a book from the shop the folders are set apart by "!".
  s = s.replace(/#.*$/, '').replace(/(\.x?html?)-\d+$/i, '$1').replace(/!+/g, '/')
  try { s = decodeURIComponent(s) } catch { /* a stray per cent sign: as it is */ }
  return s.replace(/^\/+/, '')
}
/** A chapter's own name, or nothing where it is only the name of a file. */
export const chapterName = (t: string, book = ''): string => {
  const s = t.replace(/\s+/g, ' ').trim()
  return !s || s === book || /\.x?html?(\W|$)/i.test(s) || /^(index_split|part\d{3,}|chapter_\d+$|chapter\d{3,}$|c\d{2,}$|xhtml|text\/)/i.test(s) ? '' : s
}

/** Tags and entities out of a blurb. No markup in it is ever drawn. */
export function plainText(html: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–', hellip: '…', bull: '•', middot: '·', laquo: '«', raquo: '»', sbquo: '‚', bdquo: '„', copy: '©', reg: '®', trade: '™', deg: '°', euro: '€', pound: '£', szlig: 'ß', aelig: 'æ', oelig: 'œ', oslash: 'ø', iexcl: '¡', iquest: '¿', shy: '' }
  // "&eacute;" is an e with an acute on it, and so for the others.
  const accents: Record<string, string> = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303', cedil: '\u0327', ring: '\u030a', caron: '\u030c' }
  return html.replace(/<(br|\/p|\/div|\/h\d|\/li)[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => { const c = parseInt(h, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m }).replace(/&#(\d+);/g, (m, d) => (Number(d) > 0 && Number(d) < 0x110000 ? String.fromCodePoint(Number(d)) : m))
    .replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron);/gi, (_, l, a) => (l + accents[a.toLowerCase()]).normalize('NFC')).replace(/&(\w+);/g, (m, n) => named[n.toLowerCase()] ?? m).replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

export async function readKobo(bytes: Uint8Array, wal?: Uint8Array | null): Promise<KoboLibrary> {
  const db = await openKobo(bytes, wal)
  try { const [books, notes] = [booksIn(db), notesIn(db)]; return { books, notes: notes ?? [], ...(notes ? {} : { unmarked: true as const }) } } finally { db.close() }
}

function booksIn(db: Database): KoboBook[] {
  const has = tableColumns(db, 'content')
  const missing = ['ContentID', 'ContentType', 'Title'].filter((c) => !has.has(c))
  if (missing.length) throw new KoboParseError(`This doesn’t look like a Kobo’s database, or Kobo has changed its format (missing: ${missing.join(', ')}).`)
  const col = (name: string) => (has.has(name) ? `"${name}"` : `NULL AS "${name}"`)
  const want = ['Attribution', 'Series', 'SeriesNumber', 'Publisher', 'Language', 'ISBN', 'Description', 'MimeType', 'ReadStatus', '___PercentRead', 'TimeSpentReading', 'ChapterIDBookmarked', 'DateAdded', 'DateCreated', '___SyncTime',
    'LastTimeStartedReading', 'LastTimeFinishedReading', 'DateLastRead', 'ImageId', 'IsDownloaded', 'Accessibility']
  // Types are kept as text on some firmware and as numbers on others.
  const books = rowsOf(db, `SELECT ContentID, Title, ${want.map(col).join(', ')} FROM content WHERE CAST(ContentType AS INTEGER) = 6`)
  const chapters = chaptersIn(db, has)
  const shelves = shelvesIn(db)
  return books.flatMap((r): KoboBook[] => {
    const id = str(r.ContentID)
    const side = id.startsWith('file:')
    if (!id || /getpocket|pocket/i.test(str(r.MimeType)) || /^https?:/i.test(id)) return []
    if (!side && (num(r.Accessibility) === 6 || (r.IsDownloaded !== null && !yes(r.IsDownloaded)))) return []
    // Fonts, dictionaries and pictures that a Kobo also lists as if they were books.
    if (/\.(jpe?g|png|gif|bmp|tiff?|ttf|otf|zip|dict)$/i.test(id)) return []
    const s = num(r.ReadStatus) ?? 0
    const percent = Math.max(0, Math.min(100, Math.round(num(r.___PercentRead) ?? 0)))
    const status = s === 2 ? 'finished' : s === 1 || percent > 0 ? 'reading' : 'unread'
    const lastRead = dayIn(r.DateLastRead) ?? undefined
    return [{
      id, title: str(r.Title) || nameOf(id), author: str(r.Attribution).replace(/\s*[;&]\s*/g, ', '), series: some(str(r.Series)), seriesNo: num(str(r.SeriesNumber).replace(',', '.').replace(/^#/, '')),
      publisher: some(str(r.Publisher)), language: some(str(r.Language)), isbn: normalizeIsbn(r.ISBN) ?? undefined, about: some(plainText(str(r.Description))),
      format: formatOf(id, str(r.MimeType)), status, percent: status === 'finished' ? 100 : percent, secsRead: Math.max(0, num(r.TimeSpentReading) ?? 0), bookmark: some(str(r.ChapterIDBookmarked)),
      added: dayIn(r.DateAdded) ?? dayIn(r.DateCreated) ?? dayIn(r.___SyncTime) ?? undefined,
      started: status === 'unread' ? undefined : dayIn(r.LastTimeStartedReading) ?? undefined, finished: status === 'finished' ? dayIn(r.LastTimeFinishedReading) ?? lastRead : undefined,
      lastRead: status === 'unread' ? undefined : lastRead, lastAt: status === 'unread' ? undefined : momentIn(r.DateLastRead), imageId: some(str(r.ImageId)), shelves: shelves.get(id) ?? [], chapters: chapters.get(id) ?? [],
    }]
  })
}
const nameOf = (id: string) => { let s = id.split('/').at(-1) ?? id; try { s = decodeURIComponent(s) } catch { /* as it is */ } return s.replace(/(\.kepub)?\.\w+$/, '') }

/**
 * Chapters as the Kobo lists them: a row (type 9) for each file in the book, and one (type 899) for each line of
 * its table of contents, where the names are. Only a second choice: the book's own file says it better (epub.ts).
 */
function chaptersIn(db: Database, has: Set<string>): Map<string, KoboBook['chapters']> {
  const out = new Map<string, KoboBook['chapters']>()
  if (!has.has('BookID')) return out
  const col = (name: string) => (has.has(name) ? `"${name}"` : `NULL AS "${name}"`)
  const rows = rowsOf(db, `SELECT ContentID, BookID, Title, CAST(ContentType AS INTEGER) AS kind, ${['VolumeIndex', '___FileOffset', '___FileSize'].map(col).join(', ')} FROM content WHERE CAST(ContentType AS INTEGER) IN (9, 899) AND BookID IS NOT NULL ORDER BY BookID, VolumeIndex`)
  const by = new Map<string, { files: Record<string, unknown>[]; names: Map<string, string> }>()
  for (const r of rows) {
    const book = str(r.BookID)
    const b = by.get(book) ?? { files: [], names: new Map<string, string>() }
    by.set(book, b)
    if (r.kind === 9) b.files.push(r)
    else { const f = fileIn(str(r.ContentID), book); const name = chapterName(str(r.Title)); if (name && !b.names.has(f)) b.names.set(f, name) }
  }
  for (const [book, { files, names }] of by) {
    const sizes = files.map((r) => num(r.___FileSize) ?? 0)
    const offsets = files.map((r) => num(r.___FileOffset))
    // Both have been seen as per cent of the book. Where they aren't, the sizes still say how much each takes.
    const percent = offsets.every((o, i) => o !== undefined && o >= 0 && o <= 100 && (!i || o >= offsets[i - 1]!)) && (offsets.at(-1) ?? 0) > 0
    const all = sizes.reduce((a, b) => a + b, 0)
    let before = 0
    out.set(book, files.map((r, i) => {
      const file = fileIn(str(r.ContentID), book)
      const at = percent ? offsets[i]! / 100 : all ? before / all : undefined
      before += sizes[i]
      return { file, title: names.get(file) ?? chapterName(str(r.Title)), at }
    }))
  }
  return out
}

function shelvesIn(db: Database): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const [has, names] = [tableColumns(db, 'ShelfContent'), tableColumns(db, 'Shelf')]
  if (!has.has('ShelfName') || !has.has('ContentId')) return out
  const live = has.has('_IsDeleted') ? `WHERE lower(COALESCE(_IsDeleted, 'false')) NOT IN ('true', '1')` : ''
  const deleted = new Set(names.has('Name') && names.has('_IsDeleted') ? rowsOf(db, 'SELECT Name, _IsDeleted FROM Shelf').filter((r) => yes(r._IsDeleted)).map((r) => str(r.Name)) : [])
  for (const r of rowsOf(db, `SELECT ShelfName, ContentId FROM ShelfContent ${live}`)) {
    const [id, name] = [str(r.ContentId), str(r.ShelfName)]
    if (name && !deleted.has(name)) out.set(id, [...new Set([...(out.get(id) ?? []), name])].sort())
  }
  return out
}

function notesIn(db: Database): KoboNote[] | null {
  const has = tableColumns(db, 'Bookmark')
  if (!['BookmarkID', 'VolumeID'].every((c) => has.has(c)) || !(has.has('Text') || has.has('Annotation'))) return null
  const col = (name: string) => (has.has(name) ? `"${name}"` : `NULL AS "${name}"`)
  return rowsOf(db, `SELECT BookmarkID, VolumeID, ${['ContentID', 'Text', 'Annotation', 'DateCreated', 'ChapterProgress', 'Hidden', 'Type'].map(col).join(', ')} FROM Bookmark`).flatMap((r): KoboNote[] => {
    const [text, said] = [str(r.Text), str(r.Annotation)]
    // A folded corner has neither, and says only where you were.
    if (!str(r.BookmarkID) || (!text && !said) || yes(r.Hidden) || /dogear/i.test(str(r.Type))) return []
    const p = num(r.ChapterProgress)
    return [{ id: str(r.BookmarkID), book: str(r.VolumeID), chapterId: str(r.ContentID), text: tidy(text), said: tidy(said), on: dayIn(r.DateCreated) ?? undefined, progress: p !== undefined && p >= 0 && p <= 1 ? p : undefined }]
  })
}
/** A marked passage carries the book's own line breaks and indents. */
const tidy = (s: string) => s.replace(/\u00ad/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\r?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()

/* ── the device ──────────────────────────────────────────────────────────── */
/** The models by the end of the last field of `.kobo/version`. One that isn't here is simply "Kobo". */
const MODELS: Record<string, string> = {
  371: 'Kobo Glo HD', 373: 'Kobo Aura ONE', 376: 'Kobo Clara HD', 377: 'Kobo Forma', 382: 'Kobo Nia', 383: 'Kobo Sage', 384: 'Kobo Libra H2O', 386: 'Kobo Clara 2E', 387: 'Kobo Elipsa', 388: 'Kobo Libra 2', 389: 'Kobo Elipsa 2E', 390: 'Kobo Libra Colour', 391: 'Kobo Clara BW', 393: 'Kobo Clara Colour',
}
/** The file also has the serial number, first. It is not kept, and never leaves this function. */
export const deviceOf = (version: string) => MODELS[/0*(\d{3})\s*$/.exec(version.split(',').at(-1) ?? '')?.[1] ?? ''] ?? 'Kobo'

/** Where the Kobo keeps the picture it made of a cover: two folders out of a hash of its name. */
export function coverPaths(imageId: string): string[] {
  let h = 0
  for (const b of new TextEncoder().encode(imageId)) { h = ((h << 4) + b) >>> 0; h = (h ^ ((h & 0xf0000000) >>> 23)) >>> 0; h &= 0x0fffffff }
  const dir = `.kobo-images/${h & 0xff}/${(h & 0xff00) >>> 8}`
  return ['N3_FULL', 'N3_LIBRARY_FULL', 'AndroidBookLoadTablet_Aspect', 'N3_LIBRARY_GRID'].map((k) => `${dir}/${imageId} - ${k}.parsed`)
}

/* ── Calibre ─────────────────────────────────────────────────────────────── */
export interface FromCalibre { path: string; uuid?: string; title: string; author: string; tags: string[]; year?: number; series?: string; seriesNo?: number; language?: string; isbn?: string; publisher?: string; about?: string }
/** `metadata.calibre`, the list Calibre leaves at the top of a device it sends to. It is where your own tags are. */
export function readCalibre(json: string): FromCalibre[] {
  let raw: unknown
  try { raw = JSON.parse(json) } catch { return [] }
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x): FromCalibre[] => {
    if (!x || typeof x !== 'object' || typeof x.lpath !== 'string') return []
    const words = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : [])
    return [{
      path: x.lpath, uuid: some(str(x.uuid)), title: str(x.title), author: words(x.authors).join(', '), tags: words(x.tags), year: yearIn(str(x.pubdate)), series: some(str(x.series)), seriesNo: num(x.series_index),
      language: some(words(x.languages)[0] ?? ''), isbn: normalizeIsbn(x.identifiers?.isbn ?? x.isbn) ?? undefined, publisher: some(str(x.publisher)), about: some(plainText(str(x.comments))),
    }]
  })
}
/** Calibre writes the year 101 for "no date". */
export const yearIn = (s: string): number | undefined => { const m = /^\s*(\d{4})/.exec(s); const y = m ? Number(m[1]) : NaN; return y > 1000 && y < 2200 ? y : undefined }

/* ── where it is ─────────────────────────────────────────────────────────── */
export const pathOf = (id: string) => { const p = id.replace(/^file:\/\/\/mnt\/(onboard|sd)\//, ''); try { return decodeURIComponent(p) } catch { return p } }
/** A path on the drive for a book you put there, or null for one from the shop. */
export const fileOf = (kobo: string): string | null => (/^file:\/\/\/mnt\/onboard\//.test(kobo) ? pathOf(kobo) : null)
