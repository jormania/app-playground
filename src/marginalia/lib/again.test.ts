import { describe, expect, it } from 'vitest'
import type { Note } from '../domain'
import { another } from './again'

const n = (id: string, book: string, on: string, text: string): Note => ({ id, book, on, text, said: '' })
const LONG = 'and a good many more words than that, so that it is worth reading twice'

describe('passages that come back', () => {
  it('gives another each time it is asked, and the same one all day', () => {
    const notes = ['a', 'b', 'c'].map((x) => n(x, x, '2025-01-01', `${x} ${LONG}`))
    const of = [0, 1, 2, 3, 4, 5].map((t) => another(notes, '2026-12-29', t)!.id)
    of.slice(1).forEach((id, i) => expect(id).not.toBe(of[i]))
    expect(new Set(of.slice(0, 3)).size).toBe(3)
    expect(another(notes, '2026-12-29', 3)!.id).toBe(of[3])
    expect(another(notes.slice(0, 1), '2026-12-29', 2)!.id).toBe('a')
    expect(another([], '2026-12-29', 2)).toBeNull()
  })
})
