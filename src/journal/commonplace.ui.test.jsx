// @vitest-environment happy-dom
// The commonplace layer in the app itself: list rows with one open control, chips that
// combine into the search, matched words in context, the thread card, Related, the
// Rediscover view, the sync banner, the edit-conflict note and the calendar's keys.
import { test, expect, beforeEach, afterEach, vi, onTestFinished } from 'vitest'
import { render, screen, cleanup, fireEvent, within, act, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import SyncBanner from './SyncBanner.jsx'
import EntryEditor from './EntryEditor.jsx'
import CalendarView from './CalendarView.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'
import { getSeen } from './store.js'
import { todayKey, shiftDay } from './dates.js'

const J = [
  { id: 'a', date: '2024-03-02', title: 'swifts over the courtyard', entry: 'The swifts came back screaming over the courtyard, circling the chimney.', tags: ['birds', 'spring'], people: [] },
  { id: 'b', date: '2025-03-04', title: 'the swifts again', entry: 'Swifts circling the chimney at dusk, the same screaming loops as last year.', tags: ['birds'], people: [] },
  { id: 'c', date: '2025-06-10', title: 'Mara laughing', entry: 'Mara laughed so hard at the tram stop that a stranger laughed too.', tags: ['laughter'], people: ['Mara'] },
  { id: 'd', date: '2026-01-15', title: 'snow on the bench', entry: 'Mara wrote her name in the snow on the park bench.', tags: ['snow', 'birds'], people: ['Mara'] },
  { id: 'e', date: '2026-02-20', title: 'bread', entry: 'Warm bread from the bakery on the corner, the paper bag going translucent.', tags: ['food'], people: [] },
  { id: 'f', date: '2025-02-20', title: 'tea', entry: 'A glass of linden tea, steam fogging the window.', tags: ['food'], people: [] },
]

beforeEach(() => {
  Element.prototype.animate = undefined
  localStorage.clear()
  localStorage.setItem('jod_fixture_entries', JSON.stringify(J))
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

async function start() {
  render(<App />)
  await screen.findAllByText(/./, { selector: '.row-title' })
}
const search = () => screen.getByRole('searchbox', { name: 'Search delights' })

test('a list row has one open control, with its chips beside it and not inside it', async () => {
  await start()
  const row = document.querySelector('.entry-row')
  const open = row.querySelector('.row-open')
  expect(open.tagName).toBe('BUTTON')
  expect(open.querySelector('button')).toBeNull()
  expect(row.getAttribute('role')).toBeNull()
  await userEvent.click(open)
  expect(document.querySelector('.entry-view h1').textContent).toBe('bread')
})

test('chips combine in the search box, and one tag alone gets a thread card', async () => {
  await start()
  const birds = screen.getAllByRole('button', { name: 'birds' })[0]
  await userEvent.click(birds)
  expect(search().value).toBe('#birds')
  expect(document.querySelectorAll('.entry-row').length).toBe(3)
  const card = screen.getByRole('region', { name: 'About #birds' })
  expect(card.textContent).toMatch(/3 delights/)
  expect(card.textContent).toMatch(/March 2024 – January 2026/)
  // A second chip narrows: birds AND Mara.
  await userEvent.click(within(document.querySelector('.list')).getAllByRole('button', { name: 'Mara' })[0])
  expect(search().value).toBe('#birds @Mara')
  expect([...document.querySelectorAll('.row-title')].map(n => n.textContent)).toEqual(['snow on the bench'])
  // Clicking the same chip again doesn't repeat it.
  await userEvent.click(within(document.querySelector('.list')).getAllByRole('button', { name: 'Mara' })[0])
  expect(search().value).toBe('#birds @Mara')
})

test('a word search shows the matched words in context', async () => {
  await start()
  await userEvent.type(search(), 'chimney')
  const marks = [...document.querySelectorAll('.row-excerpt mark')].map(m => m.textContent.toLowerCase())
  expect(marks.length).toBe(2)
  expect(marks.every(m => m === 'chimney')).toBe(true)
  expect(document.querySelector('.search-hint')).not.toBeNull()
})

test('an open delight lists related ones with the reason in words, and opening one is remembered here', async () => {
  await start()
  await userEvent.type(search(), 'swifts again')
  await userEvent.click(document.querySelector('.row-open'))
  const section = screen.getByRole('region', { name: 'Related' })
  const first = within(section).getAllByRole('button')[0]
  expect(first.textContent).toMatch(/swifts over the courtyard/)
  expect(first.textContent).toMatch(/Both tagged birds/)
  expect(first.textContent).toMatch(/Both mention/)
  expect(getSeen().b).toBeTruthy()
  await userEvent.click(first)
  expect(document.querySelector('.entry-view h1').textContent).toBe('swifts over the courtyard')
  expect(getSeen().a).toBeTruthy()
})

test('Rediscover brings delights back at random, by echo and by motif, without counting anything against you', async () => {
  await start()
  await userEvent.click(screen.getAllByRole('button', { name: /Rediscover/ })[0])
  const random = screen.getByRole('region', { name: 'A delight at random' })
  const before = random.querySelector('.rd-title').textContent
  await userEvent.click(within(random).getByRole('button', { name: 'Another' }))
  expect(random.querySelector('.rd-title').textContent).not.toBe(before)
  // Echoes are found after the first paint.
  const echoes = screen.getByRole('region', { name: 'Echoes' })
  await waitFor(() => expect(echoes.querySelector('.rd-echo')).not.toBeNull())
  expect(echoes.textContent).toMatch(/swifts over the courtyard/)
  expect(echoes.textContent).toMatch(/the swifts again/)
  // A motif runs the search that shows its evidence.
  const motifs = screen.getByRole('region', { name: 'What keeps coming back' })
  await userEvent.click(within(motifs).getByRole('button', { name: /#birds · 3/ }))
  expect(search().value).toBe('#birds')
  expect(document.querySelectorAll('.entry-row').length).toBe(3)
  // No streaks, scores or grades anywhere on the page.
  expect(document.body.textContent).not.toMatch(/streak|score|best|worst|missed/i)
})

test('the sync banner says what did not reach Notion and offers a way out for each', async () => {
  const actions = { retry: vi.fn(), keepMine: vi.fn(), useTheirs: vi.fn(), keepAsDraft: vi.fn(), mergeInto: vi.fn(), discard: vi.fn() }
  vi.stubGlobal('confirm', vi.fn(() => true))
  const op = (reason, kind = 'update') => ({ tempId: reason, kind, id: 'x', reason, message: 'validation_error', entry: { date: '2026-11-02', title: reason, entry: 't' }, remote: { id: 'r' } })
  render(<SyncBanner status={{ pending: 4, blocked: [op('conflict'), op('date-taken', 'create'), op('refused', 'create')], lastError: null }} offline={false} actions={actions} />)
  expect(screen.getByRole('status').textContent).toMatch(/1 change waits to sync/)
  expect(screen.getByRole('status').textContent).toMatch(/3 changes didn’t reach Notion/)
  await userEvent.click(screen.getByRole('button', { name: 'Keep mine' }))
  expect(actions.keepMine).toHaveBeenCalledWith(expect.objectContaining({ tempId: 'conflict' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add to that day’s delight' }))
  expect(actions.mergeInto).toHaveBeenCalledWith(expect.objectContaining({ tempId: 'date-taken' }))
  await userEvent.click(screen.getByRole('button', { name: 'Keep as draft' }))
  expect(actions.keepAsDraft).toHaveBeenCalledWith(expect.objectContaining({ tempId: 'refused' }))
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(actions.retry).toHaveBeenCalled()
})

test('the sync banner stays away when nothing needs a decision', () => {
  const { container } = render(<SyncBanner status={{ pending: 2, blocked: [], lastError: null }} offline actions={{}} />)
  expect(container.textContent).toBe('')
})

test('an edit that changed elsewhere is shown, and saving over it is an explicit choice', async () => {
  const onSave = vi.fn()
  const initial = { id: 'p1', date: '2026-11-02', title: 'mine', entry: 'my words', tags: [], people: [] }
  render(<EntryEditor initial={initial} entries={[initial]} onSave={onSave} onCancel={() => {}} onOnThisDay={() => {}}
    conflict={{ remote: { title: 'theirs', entry: 'changed on the laptop' } }} onUseTheirs={() => {}} />)
  const note = screen.getByRole('alert')
  expect(note.textContent).toMatch(/changed elsewhere/)
  expect(note.textContent).toMatch(/changed on the laptop/)
  await userEvent.click(within(note).getByRole('button', { name: 'Save mine over it' }))
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', entry: 'my words' }), { force: true })
})

test('calendar days are buttons reached with one Tab and moved through with the arrows', async () => {
  const today = todayKey()
  const yesterday = shiftDay(today, -1)
  const onOpenEntry = vi.fn()
  const onNewOn = vi.fn()
  render(<CalendarView entries={[{ id: 'y', date: yesterday, title: 'yesterday’s', entry: 'x' }]} onOpenEntry={onOpenEntry} onNewOn={onNewOn} />)
  const focusable = [...document.querySelectorAll('.cal-cell[data-day]')].filter(b => b.tabIndex === 0)
  expect(focusable.map(b => b.dataset.day)).toEqual([today])
  act(() => focusable[0].focus())
  fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' })
  // The first of the month steps back into the previous month; either way the focus
  // lands on yesterday.
  await waitFor(() => expect(document.activeElement.dataset.day).toBe(yesterday))
  fireEvent.keyDown(document.activeElement, { key: 'Enter' })
  fireEvent.click(document.activeElement)
  expect(onOpenEntry).toHaveBeenCalledWith(expect.objectContaining({ id: 'y' }))
  const future = document.querySelector(`.cal-cell[data-day="${shiftDay(today, 1)}"]`)
  if (future) {
    expect(future.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(future)
    expect(onNewOn).not.toHaveBeenCalled()
  }
})

test('a search can be saved, run again from above the list, and forgotten', async () => {
  await start()
  await userEvent.type(search(), '#birds -snow')
  await userEvent.click(screen.getByRole('button', { name: 'Save this search' }))
  expect(screen.getByRole('button', { name: 'Saved · forget it' }).getAttribute('aria-pressed')).toBe('true')
  await userEvent.clear(search())
  const strip = screen.getByRole('navigation', { name: 'Saved searches' })
  await userEvent.click(within(strip).getByRole('button', { name: '#birds -snow' }))
  expect(search().value).toBe('#birds -snow')
  expect(document.querySelectorAll('.entry-row').length).toBe(2)
  await userEvent.clear(search())
  await userEvent.click(screen.getByRole('button', { name: 'Forget saved search #birds -snow' }))
  expect(screen.queryByRole('navigation', { name: 'Saved searches' })).toBeNull()
})

test('Export offers HTML, Markdown and JSON; the text ones download at once', async () => {
  const urls = []
  const { createObjectURL, revokeObjectURL } = URL
  URL.createObjectURL = (b) => { urls.push(b); return 'blob:x' }
  URL.revokeObjectURL = () => {}
  onTestFinished(() => { URL.createObjectURL = createObjectURL; URL.revokeObjectURL = revokeObjectURL })
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { clicked.names.push(this.download) })
  clicked.names = []
  await start()
  await userEvent.click(screen.getAllByRole('button', { name: 'Export' })[0])
  const dialog = screen.getByRole('dialog', { name: 'Export' })
  expect(within(dialog).getAllByRole('button').map(b => b.querySelector('.export-name')?.textContent).filter(Boolean)).toEqual(['Book · HTML', 'Markdown', 'JSON'])
  await userEvent.click(within(dialog).getByRole('button', { name: /Markdown/ }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(clicked.names[0]).toMatch(/^journal-of-delights-\d{4}-\d{2}-\d{2}\.md$/)
  const text = await urls[0].text()
  expect(text).toContain('## the swifts again')
  expect(screen.getByText(/Exported 6 delights as Markdown/).closest('[role=status]')).toBeTruthy()
  await userEvent.click(screen.getAllByRole('button', { name: 'Export' })[0])
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /JSON/ }))
  expect(clicked.names[1]).toMatch(/\.json$/)
  expect(JSON.parse(await urls[1].text()).count).toBe(6)
})

test('dictation stays hidden until switched on, then adds finished phrases to the entry', async () => {
  class FakeRec { constructor() { FakeRec.last = this } start() {} stop() { this.onend() } }
  vi.stubGlobal('webkitSpeechRecognition', FakeRec)
  await start()
  await userEvent.click(screen.getByRole('button', { name: /Today/ }))
  expect(screen.queryByRole('button', { name: /Dictate/ })).toBeNull()
  cleanup()
  localStorage.setItem('jod_dictation', '1')
  await start()
  await userEvent.click(screen.getByRole('button', { name: /Today/ }))
  const entry = screen.getByLabelText(/Entry/)
  await userEvent.type(entry, 'At dusk.')
  await userEvent.click(screen.getByRole('button', { name: /Dictate/ }))
  act(() => FakeRec.last.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'the swifts came back' }], { isFinal: false })] }))
  expect(entry.value).toBe('At dusk.')
  expect(document.querySelector('.dictate-heard').textContent).toMatch(/the swifts came back/)
  act(() => FakeRec.last.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'the swifts came back' }], { isFinal: true })] }))
  expect(entry.value).toBe('At dusk. the swifts came back')
  await userEvent.click(screen.getByRole('button', { name: /Stop/ }))
  expect(screen.getByRole('button', { name: /Dictate/ }).getAttribute('aria-pressed')).toBe('false')
})

test('a recurring word becomes a tag on the delights chosen, and can be undone', async () => {
  const L = [
    { id: 'l1', date: '2025-01-10', title: 'lantern', entry: 'A paper lantern in the window.', tags: [], people: [] },
    { id: 'l2', date: '2025-04-02', title: 'walk', entry: 'Lanterns along the river.', tags: [], people: [] },
    { id: 'l3', date: '2025-09-15', title: 'night', entry: 'The lantern went out and we laughed.', tags: [], people: [] },
    { id: 'x1', date: '2025-02-01', title: 'bread', entry: 'Bread.', tags: [], people: [] },
    { id: 'x2', date: '2025-03-01', title: 'tea', entry: 'Tea.', tags: [], people: [] },
  ]
  localStorage.setItem('jod_fixture_entries', JSON.stringify(L))
  vi.stubGlobal('confirm', vi.fn(() => true))
  await start()
  await userEvent.click(screen.getAllByRole('button', { name: /Rediscover/ })[0])
  await userEvent.click(screen.getByRole('button', { name: 'Make “lantern” a tag' }))
  const dialog = screen.getByRole('dialog', { name: 'Tag “lantern”' })
  expect(within(dialog).getAllByRole('checkbox')).toHaveLength(3)
  // Leave the middle one out.
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /walk/ }))
  const go = within(dialog).getByRole('button', { name: 'Add #lantern to 2 delights' })
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await userEvent.click(go)
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  vi.useRealTimers()
  await waitFor(() => expect(within(dialog).getByRole('status').textContent).toMatch(/Added #lantern to 2 delights/))
  const stored = () => JSON.parse(localStorage.getItem('jod_fixture_entries'))
  expect(stored().filter(e => e.tags.includes('lantern')).map(e => e.id).sort()).toEqual(['l1', 'l3'])
  expect(stored().find(e => e.id === 'l1').entry).toBe('A paper lantern in the window.')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
  // Undo later, from Rediscover.
  await userEvent.click(screen.getByRole('button', { name: 'Undo…' }))
  const undo = screen.getByRole('dialog', { name: 'Undo a tagging' })
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await userEvent.click(within(undo).getByRole('button', { name: 'Take #lantern off 2 delights' }))
  await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
  vi.useRealTimers()
  await waitFor(() => expect(within(undo).getByRole('status').textContent).toMatch(/Took #lantern off 2 delights/))
  expect(stored().some(e => e.tags.includes('lantern'))).toBe(false)
})

test('writing today says it was added; Save draft says where the draft went', async () => {
  await start()
  await userEvent.click(screen.getByRole('button', { name: /Today/ }))
  await userEvent.type(screen.getByLabelText(/Entry/), 'Light on the radiator.')
  await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
  expect(await screen.findByText(/Kept as a draft/)).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: /Today/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Keep this delight' }))
  expect(await screen.findByText('Delight added')).toBeTruthy()
})

test('a tag chip says what the list is now searching for', async () => {
  await start()
  const row = screen.getByText('bread', { selector: '.row-title' }).closest('.entry-row')
  await userEvent.click(within(row).getByRole('button', { name: /food/ }))
  expect(await screen.findByText(/Searching for #food/)).toBeTruthy()
})

test('the first-visit card shows until Got it', async () => {
  await start()
  await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
  expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull()
  expect(localStorage.getItem('jod_hint_seen')).toBe('1')
})
