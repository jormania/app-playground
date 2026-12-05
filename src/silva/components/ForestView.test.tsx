// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { ForestView } from './ForestView'
import { EMPTY_FILTER, type LibraryFilter } from '../lib/library'
import type { Thing } from '../lib/notion'
import { thing } from './testThings'

vi.mock('./useLinkPreview', () => ({ useLinkPreview: () => null }))
vi.mock('../lib/linkPreviewCache', () => ({ getLinkPreview: vi.fn(() => new Promise(() => {})) }))
beforeEach(() => localStorage.clear())
afterEach(cleanup)

const things: Thing[] = [
  thing('ness', { kind: 'Link', body: 'The power of personal experiments', link: 'https://nesslabs.com/personal-experiments', note: 'Discovery through experimentation', kept: '2026-08-20' }),
  thing('ness2', { kind: 'Link', body: 'Curiosity Attractors', link: 'https://nesslabs.com/curiosity-attractors', kept: '2026-08-21' }),
  thing('foote', { kind: 'Passage', body: 'I can’t begin to tell you the things I discovered', kept: '2026-08-19' }),
  thing('nursery', { state: 'Understory', body: 'not kept yet' }),
]

function Harness({ onOpen = vi.fn(), initial = EMPTY_FILTER, onForage }: { onOpen?: (id: string) => void; initial?: LibraryFilter; onForage?: (q: string) => void }) {
  const [filter, setFilter] = useState<LibraryFilter>(initial)
  return (
    <ForestView
      things={things} sources={[]} loci={[]} paths={[]} vectorsById={new Map()} seen={{}} opened={{}} previews={new Map()}
      filter={filter} onFilterChange={setFilter} onOpen={onOpen} onVisit={vi.fn()}
      onEdit={vi.fn()} onRelease={vi.fn()} onDelete={vi.fn()} onSeen={vi.fn()} onMakePath={vi.fn()}
      onForage={onForage}
    />
  )
}

const titles = () => screen.queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('ForestView', () => {
  it('lists only kept things, most recently kept first, as cards', () => {
    render(<Harness />)
    expect(titles()).toEqual(['Curiosity Attractors', 'The power of personal experiments', 'I can’t begin to tell you the things I discovered'])
    expect(screen.getByText('3 kept')).toBeTruthy()
  })

  it('narrows by kind, with counts', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const kinds = screen.getByRole('group', { name: 'Kind' })
    await user.click(within(kinds).getByRole('button', { name: /Passages/ }))
    expect(titles()).toEqual(['I can’t begin to tell you the things I discovered'])
    expect(screen.getByText('1 of 3')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(titles()).toHaveLength(3)
  })

  it('finds a link by its site and its note, and says why', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('searchbox'), 'experimentation')
    expect(titles()).toEqual(['The power of personal experiments'])
    expect(screen.getByText('Found in your note')).toBeTruthy()
  })

  it('opens a site filter already set from elsewhere, and remembers the layout', async () => {
    const user = userEvent.setup()
    render(<Harness initial={{ ...EMPTY_FILTER, domain: 'nesslabs.com' }} />)
    expect(titles()).toHaveLength(2)
    expect((screen.getByRole('combobox', { name: /Site/ }) as HTMLSelectElement).value).toBe('nesslabs.com')
    await user.click(screen.getByRole('radio', { name: 'List' }))
    expect(localStorage.getItem('silva:forest-mode')).toBe('"list"')
  })

  it('opens a thing on click', async () => {
    const user = userEvent.setup()
    const onOpen = vi.fn()
    render(<Harness onOpen={onOpen} />)
    await user.click(screen.getByRole('button', { name: /^Open: Curiosity/ }))
    expect(onOpen).toHaveBeenCalledWith('ness2')
  })

  it('says so when nothing matches', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('searchbox'), 'zzzz')
    expect(screen.getByText('Nothing here matches.')).toBeTruthy()
  })
})

// The Forest matches words; Forage also matches meaning. A search here hands
// its words across rather than leaving you to type them again.
describe('ForestView, handing a search to Forage', () => {
  it('offers Forage beside the count while there are matches', async () => {
    const user = userEvent.setup()
    const onForage = vi.fn()
    render(<Harness onForage={onForage} />)
    await user.type(screen.getByRole('searchbox'), 'curiosity')
    await user.click(screen.getByRole('button', { name: 'Search by meaning in Forage' }))
    expect(onForage).toHaveBeenCalledWith('curiosity')
  })

  it('offers it again when nothing matches', async () => {
    const user = userEvent.setup()
    const onForage = vi.fn()
    render(<Harness onForage={onForage} />)
    await user.type(screen.getByRole('searchbox'), 'wonder')
    expect(screen.getByText('Nothing here matches.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Look for “wonder” by meaning in Forage/ }))
    expect(onForage).toHaveBeenCalledWith('wonder')
  })

  it('offers nothing when there is no Forage to hand to', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('searchbox'), 'curiosity')
    expect(screen.queryByRole('button', { name: /Forage/ })).toBeNull()
  })
})

// The Forest answers "what is here?": it opens on the collection's shape and
// shows its seasons when ordered by date.
describe('ForestView, the collection at a glance', () => {
  it('opens on a sentence of counts by kind', () => {
    render(<Harness />)
    expect(screen.getByText('3 kept — 2 links, 1 passage')).toBeTruthy()
  })

  it('heads each month when ordered by when things were kept', () => {
    render(<Harness />)
    expect(screen.getByRole('heading', { level: 2, name: 'August 2026' })).toBeTruthy()
  })
})
