// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { book, zip } from './fixtures/epub'
import { zipOf } from '../../shared/zip'
import { readFile, wordsIn } from './epub'

describe('what a book’s own file says', () => {
  it('has its subjects, its length, and where each chapter begins', async () => {
    const f = (await readFile(book(), 'EPUB'))!
    expect(f).toMatchObject({ subjects: ['Essays', 'Nature'], year: 2004, language: 'en', isbn: '9780691096124', words: 1000 })
    expect(f.chapters).toEqual([{ title: 'Economy', at: 0, file: 'OEBPS/c1.xhtml' }, { title: 'Reading', at: 0.1, file: 'OEBPS/c2.xhtml' }, { title: 'Spring', at: 0.4, file: 'OEBPS/c3.xhtml' }])
    expect(f.cover?.type).toBe('image/png')
  })
  it('counts a manga in an EPUB by its pages', async () => {
    const n = 12
    const f = await readFile(zip({
      'META-INF/container.xml': '<container><rootfile full-path="c.opf"/></container>',
      'c.opf': `<package><metadata></metadata><manifest>${Array.from({ length: n }, (_, i) => `<item id="p${i}" href="p${i}.xhtml"/>`).join('')}</manifest><spine>${Array.from({ length: n }, (_, i) => `<itemref idref="p${i}"/>`).join('')}</spine></package>`,
      ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}.xhtml`, '<html><body><img src="x.jpg"/></body></html>'])),
    }), 'EPUB')
    expect(f).toMatchObject({ pages: 12 })
    expect(f!.words).toBeUndefined()
  })
  it('counts the pages of a comic, and takes the first for its cover', async () => {
    const f = await readFile(zip({ 'v/010.jpg': 'ten', 'v/002.jpg': 'two', 'v/001.jpg': 'one', '__MACOSX/v/.001.jpg': '', 'ComicInfo.xml': '<ComicInfo><Series>Street</Series><Number>3</Number><Year>1998</Year><Genre>Drama, Slice of Life</Genre></ComicInfo>' }), 'Comic')
    expect(f).toMatchObject({ pages: 3, series: 'Street', seriesNo: 3, year: 1998, subjects: ['Drama', 'Slice of Life'] })
    expect(await f!.cover!.text()).toBe('one')
  })
  it('gives up quietly on what it can’t open', async () => {
    expect(await readFile(new File(['%PDF-1.4'], 'a.pdf'), 'PDF')).toBeNull()
    expect(await zipOf(new Blob([new Uint8Array(30)]))).toBeNull()
    expect(await readFile(zip({ 'a.txt': 'x' }), 'EPUB')).toBeNull()
  })
  it('counts words as a person would', () => {
    expect(wordsIn('<p>It’s a well-known <i>fact</i>.</p><p>Two</p>')).toBe(5)
    expect(wordsIn('<p>吾輩は猫である</p>')).toBe(4)
  })
})
