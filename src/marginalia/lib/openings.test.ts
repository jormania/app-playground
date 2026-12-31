import { describe, expect, it } from 'vitest'
import { EMPTY, type Book } from '../domain'
import { openingIn, openings, tasteOfIt } from './openings'

const TEXT = 'The rain had stopped before anyone thought of the washing on the line. She went out all the same, with the basket on her hip, and stood there a while.'
const b = (x: Partial<Book>): Book => ({ id: x.title ?? 'b', title: 'A Quiet House', author: 'Ann Lee', tags: ['Fiction'], shelves: [], format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '2026-01-01', mine: {}, begins: TEXT, ...x }) as unknown as Book

describe('how a book begins', () => {
  it('is never its small print', () => {
    for (const t of ['Copyright © 2004 by Ann Lee. All rights reserved.', `First published in Great Britain in 1998.\n${TEXT}`, 'This is a work of fiction. Any resemblance to actual persons is a coincidence.']) expect(openingIn(t)).toBeUndefined()
  })
  it('leaves out words somebody else signed, thanks, and who the author was', () => {
    expect(openingIn(`All things pass.\n— A. N. Other\n${TEXT}`)).toBe(TEXT)
    expect(openingIn(`My thanks to all who read this early.\n${TEXT}`)).toBe(TEXT)
    expect(openingIn(`Ann Lee was born in Leeds in 1950.\n${TEXT}`, 'Ann Lee')).toBe(TEXT)
  })
  it('skips a heading and keeps the rest as it is', () => expect(openingIn(`CHAPTER ONE\n${TEXT}`)).toBe(TEXT))
  it('gives nothing away in First lines', () => {
    expect(tasteOfIt(b({}))).toBe(TEXT)
    expect(tasteOfIt(b({ begins: `${TEXT} It was a quiet house.` }))).toBeUndefined()
    expect(tasteOfIt(b({ begins: `${TEXT} “Miss Lee,” he said.` }))).toBeUndefined()
    expect(tasteOfIt(b({ begins: `In this book I look at rain. ${TEXT}` }))).toBeUndefined()
  })
  it('are only of books that wait, and in another order the next day', () => {
    const books = Array.from({ length: 9 }, (_, i) => b({ title: `T${i}` }))
    const lib = { ...EMPTY, books: [...books, b({ title: 'Read', status: 'finished' }), b({ title: 'Gone', gone: '2026-01-01' }), b({ title: 'Pile', mine: { next: true } })] }
    const [one, two] = ['2026-12-30', '2026-12-31'].map((d) => openings(lib, d).map((x) => x.id))
    expect([...one].sort()).toEqual(books.map((x) => x.id))
    expect(two).not.toEqual(one)
    expect([...two].sort()).toEqual([...one].sort())
  })
})
