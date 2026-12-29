import { describe, expect, it } from 'vitest'
import { buildDemo } from '../data/demo'
import { manyNotes, oneNote } from './copy'
import { findNotes } from './shelf'

const lib = buildDemo(new Date(2026, 11, 29, 12))
const [note] = findNotes(lib, { query: 'true places', book: '', only: '' })
const book = lib.books.find((b) => b.id === note.book)

describe('copying notes', () => {
  it('takes the passage, what you wrote beside it, and where it is from', () => {
    expect(oneNote(note, book).plain).toBe('It is not down in any map; true places never are.\n\nMy note: Print this and put it over the desk.\n\nMoby-Dick, Herman Melville (Biographical, 10%)')
    expect(oneNote({ ...note, later: 'Still true.' }, book).html).toBe('<blockquote>It is not down in any map; true places never are.</blockquote><p><em>My note: Print this and put it over the desk.</em></p><p><em>Added later: Still true.</em></p><p>Moby-Dick, Herman Melville (Biographical, 10%)</p>')
  })
  it('puts many under their books, in the order of the pages, every one of them', () => {
    const { plain, html } = manyNotes(lib, lib.notes)
    for (const n of lib.notes) { expect(plain).toContain(n.text); expect(plain).toContain(n.said) }
    expect(plain).not.toMatch(/^[>#]/m)
    expect(html.match(/<h2>/g)).toHaveLength(new Set(lib.notes.map((n) => n.book)).size)
    const moby = manyNotes(lib, lib.notes.filter((n) => n.book === note.book)).plain
    expect(moby.startsWith('Moby-Dick, Herman Melville\n\n')).toBe(true)
    expect(moby.indexOf('sober cannibal')).toBeLessThan(moby.indexOf('true places'))
  })
  it('never lets a book’s words become markup', () => {
    expect(oneNote({ ...note, text: 'a <b>&\nc', said: '' }, undefined)).toEqual({ plain: 'a <b>&\nc\n\nA book no longer here (Biographical, 10%)', html: '<blockquote>a &lt;b&gt;&amp;<br>c</blockquote><p>A book no longer here (Biographical, 10%)</p>' })
  })
})
