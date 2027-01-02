// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { FilterBar } from './FilterBar'
import { Finding, Found, placesOf } from './Found'

afterEach(cleanup)

const NONE = { q: '', state: '', genre: '', lonely: '', star: false }
function List() {
  const [f, setF] = useState(NONE)
  const set = (p: Partial<typeof NONE>) => setF({ ...f, ...p })
  return (
    <FilterBar search={{ value: f.q, set: (q) => set({ q }), label: 'Find a book' }}
      quick={{ label: 'Status', value: f.state, set: (state) => set({ state }), options: [{ value: '', label: 'All' }, { value: 'read', label: 'Read' }] }}
      fields={[
        { key: 'genre', label: 'Genre', value: f.genre, set: (genre) => set({ genre }), options: [{ value: 'sf', label: 'Science fiction', count: 3 }, { value: 'h', label: 'History' }] },
        { key: 'lonely', label: 'Shelf', value: f.lonely, set: (lonely) => set({ lonely }), options: [{ value: 'only' }] },
        { key: 'star', label: 'Starred', on: f.star, set: (star) => set({ star }) },
      ]}
      found="12 books" clear={() => setF(NONE)} />
  )
}

describe('FilterBar', () => {
  it('keeps the filters behind one button, and asks nothing that has one answer', () => {
    render(<List />)
    expect(screen.queryByLabelText('Genre')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()
    const button = screen.getByRole('button', { name: 'Filters' })
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('option', { name: 'Science fiction (3)' })).toBeTruthy()
    expect(screen.queryByLabelText('Shelf')).toBeNull()
    fireEvent.keyDown(screen.getByLabelText('Genre'), { key: 'Escape' })
    expect(screen.queryByLabelText('Genre')).toBeNull()
    expect(document.activeElement).toBe(button)
  })
  it('says what is chosen while the filters are closed, and takes each away', () => {
    render(<List />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.change(screen.getByLabelText('Genre'), { target: { value: 'sf' } })
    fireEvent.click(screen.getByRole('button', { name: 'Starred' }))
    fireEvent.click(screen.getByRole('button', { name: 'Filters 2' }))
    expect(screen.queryByLabelText('Genre')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove the filter Genre: Science fiction' }))
    expect(screen.getByRole('button', { name: 'Filters 1' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy()
  })
  it('can clear a search or a quick choice too', () => {
    render(<List />)
    fireEvent.change(screen.getByLabelText('Find a book'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Read' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('Found', () => {
  const marks = (query: string, text: string) => { const { container } = render(<Finding query={query}><Found>{text}</Found></Finding>); expect(container.textContent).toBe(text); return [...container.querySelectorAll('mark')].map((m) => m.textContent) }
  it('marks every word looked for, whatever its case or accents', () => {
    expect(marks('carturesti SEA', 'By the sea, at Cărturești: the Sea again')).toEqual(['sea', 'Cărturești', 'Sea'])
    expect(marks('cafe', 'cafe\u0301 noir')).toEqual(['cafe\u0301'])
  })
  it('keeps its place after letters that fold to another length, and joins what overlaps', () => {
    expect(marks('shams', '𝒜 İstanbul, then Shams')).toEqual(['Shams'])
    expect(placesOf('lighthouse', ['light', 'ghthou'])).toEqual([[0, 8]])
  })
  it('marks nothing without a search, or for one letter', () => {
    expect(marks('', 'a sea')).toEqual([])
    expect(marks('a', 'a sea')).toEqual([])
  })
})

it('is never wider than its place, so the row of choices scrolls and nothing runs off a phone', () => {
  // No layout in a test browser: what was missing was this, and the page clipped it without a word (January 2027).
  const css = readFileSync('src/shared/filterBar.module.css', 'utf8')
  for (const c of ['bar', 'top']) expect(css.match(new RegExp(`\\n\\.${c} \\{[^}]*\\}`))![0], c).toContain('grid-template-columns: minmax(0, 1fr)')
})
