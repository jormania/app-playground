// @vitest-environment happy-dom
// End-to-end over the demo store: the flows LOOM_AUDIT.md proved broken (U1,
// U2, R1) are run through the real components here, not just the model.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { ThemeProvider } from './lib/themeContext'
import { LexiconProvider } from './lib/lexiconContext'
import App from './App.jsx'
import RewarpRitual from './components/RewarpRitual.jsx'
import { weekDays, dateKey, startOfWeek } from './lib/model.js'

const mount = () => render(<ThemeProvider><LexiconProvider><App /></LexiconProvider></ThemeProvider>)
const stored = () => JSON.parse(localStorage.getItem('loom_threads') || '[]')
const trash = () => JSON.parse(localStorage.getItem('loom_trash') || '[]')

afterEach(cleanup)
beforeEach(() => { localStorage.clear(); localStorage.setItem('loom_view_prefs', JSON.stringify({ view: 'skeins' })) })

describe('undo (demo store)', () => {
  it('U1: unravel then undo restores the same id, once, and empties the trash', async () => {
    mount()
    await screen.findAllByText('Sweep the loom room')
    const before = stored().length
    const row = screen.getAllByText('Sweep the loom room')[0].closest('li')
    fireEvent.click(row.querySelector('[aria-label*="delete"]'))
    await waitFor(() => expect(stored().length).toBe(before - 1))
    const id = trash()[0].id
    fireEvent.click(await screen.findByRole('button', { name: /re-?ravel|undo/i }))
    await waitFor(() => expect(stored().length).toBe(before))
    expect(stored().filter(t => t.id === id)).toHaveLength(1)
    expect(trash()).toHaveLength(0)
  })

  it('two deletes keep two undo buttons', async () => {
    mount()
    await screen.findAllByText('Sweep the loom room')
    const del = text => fireEvent.click(screen.getAllByText(text)[0].closest('li').querySelector('[aria-label*="delete"]'))
    del('Sweep the loom room')
    del('Warp the new pattern')
    await waitFor(() => expect(screen.getAllByRole('button', { name: /re-?ravel|undo/i })).toHaveLength(2))
  })
})

describe('rhythm templates (U2, P0-5)', () => {
  it('asks first, touches only this week on, and undoes as one batch', async () => {
    const monday = dateKey(startOfWeek(new Date()))
    const past = dateKey(new Date(new Date().setDate(new Date().getDate() - 14)))
    localStorage.setItem('loom_threads', JSON.stringify([
      { id: 'seed', title: 'Stretch', skein: 'Body', day: null, order: 0, done: false },
      { id: 'now', title: 'Stretch', skein: 'Body', day: monday, order: 0, done: false },
      { id: 'old', title: 'Stretch', skein: 'Body', day: past, order: 0, done: true },
    ]))
    localStorage.setItem('loom_rhythm_skeins', JSON.stringify([{ skeinName: 'Body', days: null }]))
    mount()
    const slot = (await screen.findAllByText('Stretch'))[0].closest('li')
    fireEvent.click(slot.querySelector('[aria-label*="delete"]'))
    // Nothing goes until it is confirmed.
    expect(stored()).toHaveLength(3)
    fireEvent.click(await screen.findByRole('button', { name: 'Unravel' }))
    await waitFor(() => expect(stored().map(t => t.id)).toEqual(['old']))
    fireEvent.click(await screen.findByRole('button', { name: /re-?ravel|undo/i }))
    await waitFor(() => expect(stored().map(t => t.id).sort()).toEqual(['now', 'old', 'seed']))
  })
})

describe('Re-warp (R1, P1-5)', () => {
  it('starts from the first thread each time it opens', () => {
    const days = weekDays(new Date(2026, 11, 9))
    const carried = [1, 2].map(n => ({ id: 'c' + n, title: 'Old ' + n, day: '2026-11-2' + n, done: false }))
    const actions = { patchThread: vi.fn(), toggleWoven: vi.fn() }
    const ui = open => <LexiconProvider><RewarpRitual open={open} carried={carried} threads={carried} days={days} actions={actions} onClose={() => {}} /></LexiconProvider>
    const r = render(ui(true))
    fireEvent.click(screen.getByText('Leave it'))
    fireEvent.click(screen.getByText('Leave it'))
    r.rerender(ui(false))
    r.rerender(ui(true))
    expect(screen.getByText('Old 1')).toBeTruthy()
  })
})
