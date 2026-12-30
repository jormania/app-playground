import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Library } from '../domain'
import { enjoyed } from './authors'

let n = 0
const b = (title: string, author: string, p: Partial<Book> = {}): Book => ({ id: `b${n++}`, kobo: title, title, author, format: 'EPUB', status: 'finished', percent: 100, secsRead: 0, added: '2026-01-01', finished: '2026-03-01', tags: [], shelves: [], mine: {}, gone: null, hasCover: false, ...p })
const lib = (...books: Book[]): Library => ({ ...EMPTY, books })

describe('authors you enjoyed', () => {
  it('takes everyone you read to the end, those you loved first, and says why', () => {
    const xs = enjoyed(lib(b('Mickey7: A Novel', 'Edward Ashton'), b('Solaris', 'Stanisław Lem', { mine: { verdict: 'loved' } }), b('Fiasco', 'Stanisław Lem', { status: 'unread', percent: 0, finished: undefined })))
    expect(xs.map((x) => [x.name, x.why])).toEqual([['Stanisław Lem', 'You loved Solaris'], ['Edward Ashton', 'You finished Mickey7']])
    expect(xs[0].waiting.map((x) => x.title)).toEqual(['Fiasco'])
  })
  it('leaves out who you gave up on, didn’t like or haven’t read, and names that are nobody’s', () => {
    expect(enjoyed(lib(
      b('A', 'One Two', { status: 'reading', finished: undefined, mine: { status: 'dropped' } }), b('B', 'Three Four', { mine: { verdict: 'so-so' } }), b('C', 'Five Six', { status: 'unread', finished: undefined }),
      b('D', 'Unknown'), b('E', 'King, Stephen'), b('F', 'A One, B Two, C Three, D Four'),
    ))).toEqual([])
  })
  it('gives each of two authors of one book their due', () => { expect(enjoyed(lib(b('Good Omens', 'Terry Pratchett, Neil Gaiman'))).map((x) => x.name).sort()).toEqual(['Neil Gaiman', 'Terry Pratchett']) })
})
