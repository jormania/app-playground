import initSqlJs from 'sql.js'

/** For tests: a KoboReader.sqlite made of rows, with only the columns the rows name. */
export type Row = Record<string, string | number | null>
export async function koboDb(tables: Record<string, Row[]>, wal = false): Promise<Uint8Array> {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  for (const [name, rows] of Object.entries(tables)) {
    // No marks is a table with nothing in it. For a database without the table, leave it out.
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))]
    if (!rows.length) { if (name !== 'Bookmark') continue; cols.push('BookmarkID', 'VolumeID', 'Text', 'Annotation') }
    db.run(`CREATE TABLE "${name}" (${cols.map((c) => `"${c}"`).join(', ')})`)
    for (const r of rows) db.run(`INSERT INTO "${name}" VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c] ?? null))
  }
  const out = db.export()
  db.close()
  if (wal) { out[18] = 2; out[19] = 2 }
  return out
}
export const SIDE = 'file:///mnt/onboard/'
/** A Libra's rows as they are after a book was put on by Calibre and read in. */
export const TABLES = (): Record<string, Row[]> => {
  const walden = `${SIDE}Thoreau, Henry David/Walden - Henry David Thoreau.kepub.epub`
  const chapter = (n: number, title: string, at: number): Row[] => [
    { ContentID: `${walden}!!OEBPS/c${n}.xhtml`, ContentType: '9', BookID: walden, Title: `OEBPS/c${n}.xhtml`, VolumeIndex: n, ___FileOffset: at, ___FileSize: 10 },
    { ContentID: `${walden}#(${n})OEBPS/c${n}.xhtml-1`, ContentType: '899', BookID: walden, Title: title, VolumeIndex: n },
  ]
  return {
    content: [
      { ContentID: walden, ContentType: '6', Title: 'Walden', Attribution: 'Henry David Thoreau', ReadStatus: 1, ___PercentRead: 40, TimeSpentReading: 7200, ChapterIDBookmarked: `${walden}!!OEBPS/c2.xhtml#kobo.3.1`, DateAdded: '2026-11-02T08:00:00Z', DateLastRead: '2026-12-20T21:14:00.000', LastTimeStartedReading: '2026-12-01T20:00:00Z', ISBN: '9780691096124', Description: '<p>A cabin &amp; a pond.</p>', MimeType: 'application/x-kobo-epub+zip', IsDownloaded: 'true', ImageId: 'file____mnt_onboard_walden' },
      ...chapter(1, 'Economy', 0), ...chapter(2, 'Reading', 30), ...chapter(3, 'Spring', 80),
      { ContentID: `${SIDE}Homer/The Odyssey.epub`, ContentType: '6', Title: 'The Odyssey', Attribution: 'Homer', ReadStatus: 2, ___PercentRead: 100, TimeSpentReading: 30000, DateLastRead: '2026-10-03T10:00:00Z', LastTimeFinishedReading: '2026-10-02T10:00:00Z', IsDownloaded: 'true' },
      { ContentID: `${SIDE}manga/Vol 01.cbz`, ContentType: '6', Title: 'Vol 01', Attribution: null, ReadStatus: 0, ___PercentRead: 0, IsDownloaded: 'true', Series: 'A Quiet Street', SeriesNumber: '1' },
      // What isn't a book of yours.
      { ContentID: '1234-shop', ContentType: '6', Title: 'Only offered', ReadStatus: 0, IsDownloaded: 'false', Accessibility: 1 },
      { ContentID: '1234-preview', ContentType: '6', Title: 'A preview', ReadStatus: 0, IsDownloaded: 'true', Accessibility: 6 },
      { ContentID: 'https://getpocket.com/x', ContentType: '6', Title: 'An article', ReadStatus: 0, IsDownloaded: 'true', MimeType: 'application/x-kobo-html+pocket' },
      { ContentID: `${SIDE}pictures/holiday.jpg`, ContentType: '6', Title: 'holiday', ReadStatus: 0, IsDownloaded: 'true' },
    ],
    Bookmark: [
      { BookmarkID: 'n1', VolumeID: walden, ContentID: `${walden}!!OEBPS/c2.xhtml`, Text: 'How many a man has dated a new era\n   in his life', Annotation: 'Which ones were mine?', DateCreated: '2026-12-19T20:00:00.000', ChapterProgress: 0.5, Type: 'note', Hidden: 'false' },
      { BookmarkID: 'n2', VolumeID: walden, ContentID: `${walden}!!OEBPS/c1.xhtml`, Text: 'quiet desperation', Annotation: null, DateCreated: '2026-12-02T20:00:00.000', ChapterProgress: 0.1, Type: 'highlight', Hidden: 'false' },
      { BookmarkID: 'n3', VolumeID: walden, ContentID: `${walden}!!OEBPS/c1.xhtml`, Text: 'deleted', Annotation: null, DateCreated: '2026-12-02T20:00:00.000', ChapterProgress: 0.1, Type: 'highlight', Hidden: 'true' },
      { BookmarkID: 'n4', VolumeID: walden, ContentID: `${walden}!!OEBPS/c1.xhtml`, Text: null, Annotation: null, DateCreated: '2026-12-02T20:00:00.000', ChapterProgress: 0.2, Type: 'dogear', Hidden: 'false' },
    ],
    Shelf: [{ Name: 'Slow books', _IsDeleted: 'false' }, { Name: 'Old', _IsDeleted: 'true' }],
    ShelfContent: [{ ShelfName: 'Slow books', ContentId: walden, _IsDeleted: 'false' }, { ShelfName: 'Old', ContentId: walden, _IsDeleted: 'false' }],
  }
}
