// @vitest-environment happy-dom
// End-to-end over the demo store: the flows LOOM_AUDIT.md proved broken (U1,
// U2, R1) are run through the real components here, not just the model.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from './lib/themeContext'
import { LexiconProvider } from './lib/lexiconContext'
import App from './App.jsx'
import RewarpRitual from './components/RewarpRitual.jsx'
import { weekDays, dateKey, startOfWeek } from './lib/model.js'

const mount = () => render(<ThemeProvider><LexiconProvider><App /></LexiconProvider></ThemeProvider>)
const stored = () => JSON.parse(localStorage.getItem('loom_threads') || '[]')
// A row's Delete lives in its open panel: tap the title, then Delete.
const deleteRow = li => {
  fireEvent.click(li.querySelector('[aria-expanded]'))
  fireEvent.click(within(li).getByRole('button', { name: /unravel|delete/i }))
}
const trash = () => JSON.parse(localStorage.getItem('loom_trash') || '[]')

afterEach(cleanup)
beforeEach(() => { localStorage.clear(); localStorage.setItem('loom_view_prefs', JSON.stringify({ view: 'skeins' })) })

describe('undo (demo store)', () => {
  it('U1: unravel then undo restores the same id, once, and empties the trash', async () => {
    mount()
    await screen.findAllByText('Sweep the loom room')
    const before = stored().length
    deleteRow(screen.getAllByText('Sweep the loom room')[0].closest('li'))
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
    const del = text => deleteRow(screen.getAllByText(text)[0].closest('li'))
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
    deleteRow(slot)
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
    const actions = { patchThread: vi.fn(), moveThread: vi.fn(), toggleWoven: vi.fn(), notify: vi.fn() }
    const ui = open => <LexiconProvider><RewarpRitual open={open} carried={carried} threads={carried} days={days} actions={actions} onClose={() => {}} /></LexiconProvider>
    const r = render(ui(true))
    fireEvent.click(screen.getByText('Leave it'))
    fireEvent.click(screen.getByText('Leave it'))
    r.rerender(ui(false))
    r.rerender(ui(true))
    expect(screen.getByText('Old 1')).toBeTruthy()
  })
})

describe('feedback and the open row', () => {
  it('opening a row and picking the distaff moves it, says so, and Undo puts it back', async () => {
    const monday = dateKey(startOfWeek(new Date()))
    localStorage.setItem('loom_threads', JSON.stringify([
      { id: 'a', title: 'Card the wool', skein: 'Craft', day: monday, order: 0, done: false },
    ]))
    mount()
    const li = (await screen.findAllByText('Card the wool'))[0].closest('li')
    fireEvent.click(li.querySelector('[aria-expanded]'))
    fireEvent.click(within(li).getByRole('button', { name: /distaff \(no day\)/i }))
    await waitFor(() => expect(stored()[0].day).toBeNull())
    expect(screen.getByRole('status').textContent).toMatch(/Moved “Card the wool” to the distaff/)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(stored()[0].day).toBe(monday))
  })

  it('adding a thread says where it went, and #skein files it', async () => {
    mount()
    await screen.findAllByText('Sweep the loom room')
    const field = screen.getByLabelText(/New thread/)
    fireEvent.change(field, { target: { value: 'Spin flax #Garden' } })
    fireEvent.submit(field.closest('form'))
    await waitFor(() => expect(stored().some(t => t.title === 'Spin flax' && t.skein === 'Garden')).toBe(true))
    expect(screen.getByRole('status').textContent).toMatch(/Added “Spin flax” to Garden/)
  })

  it('shows the first-run card once, until dismissed', async () => {
    localStorage.removeItem('loom_hint_seen')
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull()
    expect(localStorage.getItem('loom_hint_seen')).toBe('1')
  })
})

describe('editing a title', () => {
  it('keeps a #word the title already had, and acts only on marks typed now', async () => {
    localStorage.setItem('loom_threads', JSON.stringify([
      { id: 'r', title: 'Read the #React docs', skein: 'Study', day: null, order: 0, done: false },
    ]))
    mount()
    const li = (await screen.findAllByText('Read the #React docs'))[0].closest('li')
    fireEvent.click(li.querySelector('[aria-expanded]'))
    const input = within(li).getByLabelText(/text$/)
    fireEvent.change(input, { target: { value: 'Read the #React docs again' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(stored()[0].title).toBe('Read the #React docs again'))
    expect(stored()[0].skein).toBe('Study')
  })

  it('saves typed text before a Day pick moves the row', async () => {
    const monday = dateKey(startOfWeek(new Date()))
    localStorage.setItem('loom_threads', JSON.stringify([
      { id: 'b', title: 'Buy wool', skein: null, day: monday, order: 0, done: false },
    ]))
    localStorage.setItem('loom_view_prefs', JSON.stringify({ view: 'loom' }))
    mount()
    const li = (await screen.findAllByText('Buy wool'))[0].closest('li')
    fireEvent.click(li.querySelector('[aria-expanded]'))
    fireEvent.change(within(li).getByLabelText(/text$/), { target: { value: 'Buy merino wool' } })
    fireEvent.click(within(li).getByRole('button', { name: /distaff \(no day\)/i }))
    await waitFor(() => expect(stored()[0]).toMatchObject({ title: 'Buy merino wool', day: null }))
  })

  it('a mark typed in an open row acts once, not again on the next pick or on Done', async () => {
    localStorage.setItem('loom_threads', JSON.stringify([
      { id: 'b', title: 'Buy wool', skein: 'Home', day: null, order: 0, done: false },
      { id: 'c', title: 'Read', skein: 'Study', day: null, order: 0, done: false },
      { id: 'd', title: 'Stretch', skein: 'Body', day: null, order: 0, done: false },
    ]))
    localStorage.setItem('loom_view_prefs', JSON.stringify({ view: 'loom' }))
    mount()
    const row = title => screen.getAllByText(title)[0].closest('li')
    await screen.findAllByText('Buy wool')
    fireEvent.click(row('Buy wool').querySelector('[aria-expanded]'))
    const input = within(row('Buy wool')).getByLabelText(/text$/)
    fireEvent.change(input, { target: { value: 'Buy merino #Study' } })
    // The typed skein is saved first, then the pick overrides it.
    fireEvent.change(within(row('Buy wool')).getByRole('combobox'), { target: { value: 'Body' } })
    await waitFor(() => expect(stored().find(t => t.id === 'b')).toMatchObject({ title: 'Buy merino', skein: 'Body' }))
    const done = within(row('Buy merino')).queryByRole('button', { name: 'Done' })
    expect(done).toBeTruthy()
    fireEvent.click(done)
    await new Promise(r => setTimeout(r, 50))
    expect(stored().find(t => t.id === 'b')).toMatchObject({ title: 'Buy merino', skein: 'Body' })
  })
})
