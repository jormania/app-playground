import { describe, expect, it } from 'vitest'
import { EMPTY, type Book, type Note } from '../domain'
import { another, meetings, thisMonth } from './again'

const n = (id: string, book: string, on: string, text: string): Note => ({ id, book, on, text, said: '' })
const LONG = 'and a good many more words than that, so that it is worth reading twice'

describe('passages that come back', () => {
  it('gives another each time it is asked, and the same one all day', () => {
    const notes = ['a', 'b', 'c'].map((x) => n(x, x, '2025-01-01', `${x} ${LONG}`))
    const of = [0, 1, 2, 3, 4, 5].map((t) => another(notes, '2026-12-29', t)!.id)
    of.slice(1).forEach((id, i) => expect(id).not.toBe(of[i]))
    expect(another(notes, '2026-12-29', 3)!.id).toBe(of[3])
    expect(another(notes.slice(0, 1), '2026-12-29', 2)!.id).toBe('a')
    expect(another([], '2026-12-29', 2)).toBeNull()
  })
  it('brings this month of other years, the latest first, and not this year’s', () => {
    const of = thisMonth([n('a', 'x', '2024-12-03', 'one'), n('b', 'x', '2025-12-24', 'two'), n('c', 'x', '2025-12-02', 'three'), n('d', 'x', '2026-12-01', 'four'), n('e', 'x', '2025-11-30', 'five'), n('f', 'x', '2025-12-05', '')], '2026-12-29')
    expect(of.map((y) => [y.year, y.notes.map((x) => x.id)])).toEqual([['2025', ['c', 'b']], ['2024', ['a']]])
  })
  it('pairs two books that say the same rare words, never two places in one', async () => {
    const book = (id: string) => ({ id, title: id }) as Book
    const notes = [
      n('a', 'x', '2024-01-01', 'The lighthouse stood in a storm of gulls and salt'), n('b', 'y', '2025-01-01', 'No Lighthouses are left, she said, only the gulls remain'), n('c', 'x', '2024-01-01', 'A second lighthouse with gulls stood further along'),
      n('d', 'z', '2024-01-01', 'Bread is made of flour, water, patience and an oven'), n('e', 'y', '2024-01-01', 'He sold the horses before winter and walked to town'), n('f', 'z', '2024-01-01', 'Nobody had told them about the garden behind the school'), n('g', 'z', '2024-02-01', 'Every clock in the house was wrong in its own manner'),
      n('h', 'z', '2024-02-02', 'My uncle kept bees and spoke to them in Latin'), n('i', 'y', '2024-02-03', 'The verdict surprised everyone except the accused'), n('j', 'x', '2024-02-04', 'Maps lie politely about mountains and rudely about roads'),
    ]
    const met = (await meetings({ ...EMPTY, books: ['x', 'y', 'z'].map(book), notes }))!
    expect(met).toHaveLength(1)
    expect(met[0].words.sort()).toEqual(['gulls', 'lighthouse'])
    expect([met[0].one.book, met[0].other.book]).toEqual(['x', 'y'])
    expect(await meetings({ ...EMPTY, books: ['x', 'y', 'z'].map(book), notes: notes.slice(3) })).toEqual([])
  })
})
