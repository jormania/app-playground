import { describe, expect, it } from 'vitest'
import { EMPTY, type Book } from '../domain'
import { openingIn, tasteOfIt, tasters } from './openings'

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
  it('gives nothing away as a taster', () => {
    expect(tasteOfIt(b({}))).toBe(TEXT)
    expect(tasteOfIt(b({ begins: `${TEXT} It was a quiet house.` }))).toBeUndefined()
    expect(tasteOfIt(b({ begins: `${TEXT} “Miss Lee,” he said.` }))).toBeUndefined()
    expect(tasteOfIt(b({ begins: `In this book I look at rain. ${TEXT}` }))).toBeUndefined()
  })
  it('deals every one before any comes back, three hands at a time', () => {
    const books = Array.from({ length: 7 }, (_, i) => b({ title: `T${i}`, author: `Hand ${i % 4}` }))
    const lib = { ...EMPTY, books }
    const rounds = [0, 1, 2].map((r) => tasters(lib, '2026-12-30', r).three.map((t) => t.book.id))
    expect(new Set(rounds.flat()).size).toBe(7)
    expect(rounds.map((r) => r.length)).toEqual([3, 3, 1])
    expect(tasters(lib, '2026-12-30', 3).three.map((t) => t.book.id)).toEqual(rounds[0])
    expect(new Set(tasters(lib, '2026-12-30', 0).three.map((t) => t.book.author)).size).toBe(3)
  })
})
