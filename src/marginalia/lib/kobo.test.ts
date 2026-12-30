import { describe, expect, it } from 'vitest'
import { koboDb, SIDE, TABLES } from './fixtures/koboDb'
import { chapterName, coverPaths, deviceOf, fileIn, plainText, readCalibre, readKobo } from './kobo'

describe('reading a Kobo’s database', () => {
  it('takes your books and leaves what isn’t one', async () => {
    const { books } = await readKobo(await koboDb(TABLES()))
    expect(books.map((b) => b.title)).toEqual(['Walden', 'The Odyssey', 'Vol 01'])
    const [w, o, m] = books
    expect(w).toMatchObject({ status: 'reading', percent: 40, secsRead: 7200, added: '2026-11-02', lastRead: '2026-12-20', lastAt: new Date('2026-12-20T21:14:00').toISOString(), started: '2026-12-01', about: 'A cabin & a pond.', format: 'EPUB', shelves: ['Slow books'], isbn: '9780691096124' })
    expect(w.chapters).toEqual([{ file: 'OEBPS/c1.xhtml', title: 'Economy', at: 0 }, { file: 'OEBPS/c2.xhtml', title: 'Reading', at: 0.3 }, { file: 'OEBPS/c3.xhtml', title: 'Spring', at: 0.8 }])
    expect(o).toMatchObject({ status: 'finished', finished: '2026-10-02', percent: 100 })
    expect(m).toMatchObject({ format: 'Comic', status: 'unread', series: 'A Quiet Street', seriesNo: 1, author: '' })
  })
  it('takes marks and notes, and leaves folded corners and what you deleted', async () => {
    const { notes } = await readKobo(await koboDb(TABLES()))
    expect(notes.map((n) => n.id)).toEqual(['n1', 'n2'])
    expect(notes[0]).toMatchObject({ text: 'How many a man has dated a new era\nin his life', said: 'Which ones were mine?', progress: 0.5, on: '2026-12-19' })
  })
  it('makes do with the two columns it can’t be without', async () => {
    const { books, notes } = await readKobo(await koboDb({ content: [{ ContentID: `${SIDE}a/b.epub`, ContentType: 6, Title: 'Bare' }] }))
    expect(books).toHaveLength(1)
    expect(books[0]).toMatchObject({ title: 'Bare', author: '', status: 'unread', percent: 0, secsRead: 0, shelves: [], chapters: [] })
    expect(notes).toEqual([])
  })
  it('says so when it isn’t one', async () => {
    await expect(readKobo(await koboDb({ content: [{ a: 1 }] }))).rejects.toThrow(/missing: ContentID/)
    await expect(readKobo(new Uint8Array(200))).rejects.toThrow()
  })
  it('opens one that was left in WAL mode', async () => {
    expect((await readKobo(await koboDb(TABLES(), true))).books).toHaveLength(3)
  })
})

describe('places in a book', () => {
  it('finds the file, however the Kobo writes it', () => {
    const b = `${SIDE}x/Y (1).epub`
    expect(fileIn(`${b}!!OEBPS/c3.xhtml#kobo.12.1`, b)).toBe('OEBPS/c3.xhtml')
    expect(fileIn(`${b}#(4)OEBPS/c3.xhtml#p2`, b)).toBe('OEBPS/c3.xhtml')
    expect(fileIn(`${b}#(4)OEBPS/c3.xhtml-2`, b)).toBe('OEBPS/c3.xhtml')
    expect(fileIn('OEBPS/a%20b.xhtml')).toBe('OEBPS/a b.xhtml')
    expect(fileIn('abc-123!OEBPS!Text!c3.xhtml', 'abc-123')).toBe('OEBPS/Text/c3.xhtml')
  })
  it('doesn’t take a file’s name for a chapter’s', () => {
    expect(['OEBPS/c1.xhtml', 'part0004', 'index_split_003.html', 'chapter_12'].map((t) => chapterName(t))).toEqual(['', '', '', ''])
    expect(chapterName('  Chapter  12 ')).toBe('Chapter 12')
  })
})

describe('around the database', () => {
  it('names the model, never the serial number', () => {
    expect(deviceOf('N418170000000,4.1.15,4.38.23171,4.1.15,4.1.15,00000000-0000-0000-0000-000000000388')).toBe('Kobo Libra 2')
    expect(deviceOf('N000,1,2,3,4,00000000-0000-0000-0000-000000000390\n')).toBe('Kobo Libra Colour')
    expect(deviceOf('')).toBe('Kobo')
  })
  it('reads Calibre’s list, and lives without it', () => {
    expect(readCalibre('[{"lpath":"a/b.epub","title":"B","authors":["A","C"],"tags":["Essays"],"pubdate":"0101-01-01T00:00:00+00:00","series":"S","series_index":2.0,"languages":["eng"]}, 7, {"title":"no path"}]')).toEqual([
      { path: 'a/b.epub', title: 'B', author: 'A, C', tags: ['Essays'], year: undefined, series: 'S', seriesNo: 2, language: 'eng', isbn: undefined, publisher: undefined, about: undefined }])
    expect(readCalibre('not json')).toEqual([])
    expect(readCalibre('{}')).toEqual([])
  })
  it('takes the markup out of a blurb', () => {
    expect(plainText('<div><p>One &#8212; two</p><p>it&rsquo;s <b>three</b></p></div>')).toBe('One — two\nit’s three')
    expect(plainText('Bren&eacute; Brown &bull; &Icirc;n ro&scedil;u &laquo;Fran&ccedil;oise&raquo; &nosuch;')).toBe('Brené Brown • În roşu «Françoise» &nosuch;')
  })
  it('looks for a cover in two numbered folders', () => {
    for (const p of coverPaths('file____mnt_onboard_x_y_epub')) expect(p).toMatch(/^\.kobo-images\/\d{1,3}\/\d{1,3}\/file____mnt_onboard_x_y_epub - .+\.parsed$/)
  })
})
