/**
 * The highlights in a `.kobo/KoboReader.sqlite`, as Silva imports them (SILVA.md
 * "Kobo import"). Marginalia reads the whole library: `src/marginalia/lib/kobo.ts`.
 *
 * Kobo's schema is not a public API and has shifted across firmware
 * versions (SILVA.md's explicit "known risk"), so this queries
 * `PRAGMA table_info` first and only ever selects columns actually present,
 * rather than assuming a fixed shape. A file missing the load-bearing
 * columns fails with a legible `KoboParseError`, never a silent empty import.
 */

import type { Database } from 'sql.js'
import { normalizeIsbn } from '../bookCover'
import { koboDay, KoboParseError, openKobo, tableColumns } from './sqlite'

export { KoboParseError }

export interface KoboHighlight {
  bookmarkId: string
  volumeId: string
  bookTitle: string
  author: string
  text: string
  annotation: string
  /** ISO date (YYYY-MM-DD), or null if Kobo's DateCreated column is absent
   *  or unparseable. */
  dateCreated: string | null
  /** The book's ISBN as Kobo records it, or null when the column is absent
   *  or holds something else — an exact key for a cover lookup
   *  (shared/bookCover.ts), where a title match would happily return the wrong
   *  edition of the wrong "Meditations". */
  isbn: string | null
  /** Where in the book the highlight sits — the chapter's own title, or
   *  failing that a percentage through it. Empty when Kobo's file says
   *  neither (older firmware, or a bookmark with no chapter row). */
  locator: string
}

const REQUIRED_BOOKMARK_COLUMNS = ['BookmarkID', 'VolumeID', 'Text']

/**
 * `Locator` is documented as "chapter, page, timestamp" and was empty on
 * every imported highlight, because the importer read `VolumeID` (the book)
 * and never `ContentID` (the chapter it actually points into).
 *
 * The chapter's own title is the good answer. `ChapterProgress` — a 0..1
 * float — is the fallback for the many EPUBs whose chapter rows are titled
 * "index_split_014.html" or nothing at all: "63% in" is vague but true,
 * which is the whole bar for a locator.
 */
export function koboLocator(chapterTitle: unknown, bookTitle: string, chapterProgress: unknown): string {
  const chapter = String(chapterTitle ?? '').trim()
  // A chapter row that merely repeats the book's title locates nothing, and
  // a file name is machinery, not a chapter.
  const usable = chapter && chapter !== bookTitle.trim() && !/\.x?html?$/i.test(chapter) && !/^index_split/i.test(chapter)
  if (usable) return chapter

  const progress = typeof chapterProgress === 'number' ? chapterProgress : Number(chapterProgress)
  if (Number.isFinite(progress) && progress > 0 && progress <= 1) return `${Math.round(progress * 100)}% in`
  return ''
}

/**
 * Parses a `KoboReader.sqlite` byte array into highlights. Filters out
 * position-only bookmarks (no `Text`) — those aren't things, they're
 * reading-position markers. Never throws for a merely sparse/unusual schema;
 * only for one missing the columns a highlight can't exist without.
 */
export async function parseKoboDatabase(bytes: Uint8Array, wal?: Uint8Array | null): Promise<KoboHighlight[]> {
  const db: Database = await openKobo(bytes, wal)

  try {
    const bookmarkColumns = tableColumns(db, 'Bookmark')
    const missing = REQUIRED_BOOKMARK_COLUMNS.filter((c) => !bookmarkColumns.has(c))
    if (missing.length > 0) {
      throw new KoboParseError(
        `This doesn't look like a KoboReader.sqlite file, or its format has changed (missing: ${missing.join(', ')}).`,
      )
    }

    const contentColumns = tableColumns(db, 'content')
    const hasAnnotation = bookmarkColumns.has('Annotation')
    const hasDateCreated = bookmarkColumns.has('DateCreated')
    const hasBookTitle = contentColumns.has('BookTitle')
    const hasTitle = contentColumns.has('Title')
    const hasAttribution = contentColumns.has('Attribution')
    const hasIsbn = contentColumns.has('ISBN')
    const hasContentId = bookmarkColumns.has('ContentID')
    const hasChapterProgress = bookmarkColumns.has('ChapterProgress')

    // A chapter row's BookTitle names its parent book; a bare book row only
    // has Title. Prefer BookTitle when non-empty, fall back to Title.
    const titleExpr = hasBookTitle && hasTitle
      ? 'COALESCE(NULLIF(c.BookTitle, \'\'), c.Title)'
      : hasBookTitle ? 'c.BookTitle' : hasTitle ? 'c.Title' : '\'\''

    const sql = `
      SELECT
        b.BookmarkID as bookmarkId,
        b.VolumeID as volumeId,
        ${titleExpr} as bookTitle,
        ${hasAttribution ? 'c.Attribution' : '\'\''} as author,
        ${hasIsbn ? 'c.ISBN' : '\'\''} as isbn,
        b.Text as text,
        ${hasAnnotation ? 'b.Annotation' : '\'\''} as annotation,
        ${hasDateCreated ? 'b.DateCreated' : 'NULL'} as dateCreated,
        ${hasContentId && hasTitle ? 'ch.Title' : '\'\''} as chapterTitle,
        ${hasChapterProgress ? 'b.ChapterProgress' : 'NULL'} as chapterProgress
      FROM Bookmark b
      LEFT JOIN content c ON c.ContentID = b.VolumeID
      ${hasContentId ? 'LEFT JOIN content ch ON ch.ContentID = b.ContentID' : ''}
      WHERE b.Text IS NOT NULL AND TRIM(b.Text) != ''
    `

    const result = db.exec(sql)
    if (!result.length) return []

    const { columns, values } = result[0]
    return values
      .map((row) => {
        const record: Record<string, unknown> = {}
        columns.forEach((col, i) => { record[col] = row[i] })
        const bookTitle = String(record.bookTitle ?? '').trim() || 'Untitled'
        return {
          bookmarkId: String(record.bookmarkId ?? ''),
          volumeId: String(record.volumeId ?? ''),
          bookTitle,
          author: String(record.author ?? ''),
          isbn: normalizeIsbn(record.isbn),
          text: String(record.text ?? ''),
          annotation: String(record.annotation ?? ''),
          dateCreated: koboDay(record.dateCreated),
          locator: koboLocator(record.chapterTitle, bookTitle, record.chapterProgress),
        }
      })
      .filter((h) => h.bookmarkId && h.text)
  } finally {
    db.close()
  }
}
