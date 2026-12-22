// @vitest-environment happy-dom
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

const NAME = 'Cărturești Carusel — late-night reading room'

// Demo mode (no token) runs on fixtureClient.js, backed by localStorage — cleared per
// test so every one starts from the same seeded backlog.
beforeEach(() => {
  localStorage.clear()
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function open() {
  render(<App />)
  return screen.findByText(NAME, { selector: '.ct-open *' })
}

// The stop on the route and its card.
const rowFor = (name) => screen.getByText(name, { selector: '.ct-open *' }).closest('.stop')
// What a tap on the card hits in a real browser: the name's button, whose ::after covers the
// card (src/city/Card.jsx). Without layout, happy-dom can't route a click there.
const openFor = (name) => screen.getByText(name, { selector: '.ct-open *' }).closest('button')

// What the page says once you are back on the list.
const onList = () => screen.getByRole('tablist', { name: 'Which part of the list' })

// A horizontal touch drag well past useSwipeAction's 72px threshold, followed by the
// click a real browser fires on pointerup.
function swipe(el, dir) {
  const to = dir === 'left' ? 60 : 340
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 200, clientY: 10, pointerType: 'touch', button: 0 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: dir === 'left' ? 180 : 220, clientY: 10 })
  fireEvent.pointerMove(el, { pointerId: 1, clientX: to, clientY: 10 })
  fireEvent.pointerUp(el, { pointerId: 1, clientX: to, clientY: 10 })
  fireEvent.click(el)
}

describe('Wanderlist list swipes', () => {
  test('swipe right marks attended: the row leaves the Backlog, and Undo brings it back', async () => {
    await open()
    swipe(openFor(NAME), 'right')
    await waitFor(() => expect(screen.queryByText(NAME, { selector: '.ct-open *' })).toBeNull())
    // The swipe didn't also open the entry: the list is still what's on screen.
    expect(onList()).toBeTruthy()
    const toast = screen.getByRole('status')
    expect(within(toast).getByText(/Marked attended/)).toBeTruthy()
    await userEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(NAME, { selector: '.ct-open *' })).toBeTruthy()
  })

  test('swipe left opens Plan; saving a date shows it on the row without opening the entry', async () => {
    await open()
    swipe(openFor(NAME), 'left')
    const sheet = await screen.findByRole('dialog', { name: 'Plan it' })
    fireEvent.change(within(sheet).getByLabelText(/Planned/), { target: { value: '2027-01-15' } })
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /going/ }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const row = rowFor(NAME)
    // Under its day now, so the row only has to say that you are going.
    expect(within(row).getByText(/^going/)).toBeTruthy()
    expect(row.closest('[data-day]').dataset.day).toBe('2027-01-15')
    expect(within(row.closest('.day')).getByRole('heading', { level: 2 }).textContent).toMatch(/15 January/)
  })

  test('cancelling Plan changes nothing', async () => {
    await open()
    swipe(openFor(NAME), 'left')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Plan it' })).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor(NAME)).queryByText(/planned|going/)).toBeNull()
  })

  test('a drag that starts on the round button is a tap on that button, not a swipe', async () => {
    await open()
    const row = rowFor(NAME)
    const check = within(row).getByRole('button', { name: 'Mark attended' })
    fireEvent.pointerDown(check, { pointerId: 1, clientX: 200, clientY: 10, pointerType: 'touch', button: 0 })
    fireEvent.pointerMove(check, { pointerId: 1, clientX: 60, clientY: 10 })
    fireEvent.pointerUp(check, { pointerId: 1, clientX: 60, clientY: 10 })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('a swipe that starts on the card surface (its open-overlay) is still a swipe', async () => {
    await open()
    swipe(openFor(NAME), 'left')
    expect(await screen.findByRole('dialog', { name: 'Plan it' })).toBeTruthy()
    // …and the click that trails the gesture didn't also open the item.
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })

  test('a plain tap still opens the entry', async () => {
    await open()
    await userEvent.click(openFor(NAME))
    expect(await screen.findByRole('button', { name: /Mark attended/ })).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  test('the round ✓ also offers Undo once the row drops off the Backlog', async () => {
    await open()
    await userEvent.click(within(rowFor(NAME)).getByRole('button', { name: 'Mark attended' }))
    await waitFor(() => expect(screen.queryByText(NAME, { selector: '.ct-open *' })).toBeNull())
    expect(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' })).toBeTruthy()
  })

  test('swipes can be turned off in Settings, leaving the row a plain tap target', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Settings/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Swipe on the rows/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    // On the card's surface, i.e. its open-overlay — where a real finger lands.
    swipe(openFor(NAME), 'right')
    // No swipe fired — the trailing click opened the entry instead, still unattended.
    expect(await screen.findByRole('button', { name: /Mark attended/ })).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })
})

const back = () => act(async () => { window.history.back(); await new Promise(r => setTimeout(r, 20)) })
const openEntry = async () => { await userEvent.click(openFor(NAME)) ; return screen.findByRole('button', { name: 'Edit' }) }

describe('Wanderlist navigation', () => {
  test('Back closes an open item instead of leaving the app', async () => {
    await open()
    await openEntry()
    await back()
    expect(onList()).toBeTruthy()
  })

  test('Back from editing an item returns to that item, then to the list', async () => {
    await open()
    await userEvent.click(await openEntry())
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
    await back()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
    await back()
    expect(onList()).toBeTruthy()
  })

  test('Cancel in the editor goes back to the item it came from', async () => {
    await open()
    await userEvent.click(await openEntry())
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  test('unsaved changes ask before they are thrown away — and stay if you say no', async () => {
    await open()
    await userEvent.click(await openEntry())
    await userEvent.type(screen.getByLabelText(/Description/), ' more')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const dialog = await screen.findByRole('dialog', { name: 'Discard your changes?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByRole('dialog', { name: 'Discard your changes?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
    await back()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  test('the list keeps its scroll position across opening an item', async () => {
    await open()
    const scrollTo = vi.spyOn(window, 'scrollTo')
    Object.defineProperty(window, 'scrollY', { value: 640, configurable: true })
    await openEntry()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 640, behavior: 'instant' })
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  test('a background refresh never swaps the list for the loading placeholder', async () => {
    await open()
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.queryByText(/Gathering your list/)).toBeNull()
    expect(rowFor(NAME)).toBeTruthy()
  })
})

describe('Wanderlist editing', () => {
  test('Delete takes two taps, removes the item, and Undo restores it', async () => {
    await open()
    await userEvent.click(await openEntry())
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tap again to delete' }))
    await waitFor(() => expect(screen.queryByText(NAME, { selector: '.ct-open *' })).toBeNull())
    await userEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(NAME, { selector: '.ct-open *' })).toBeTruthy()
  })

  test('adding something already on the list says so', async () => {
    await open()
    await userEvent.click(screen.getByTitle('Add something to your list'))
    await userEvent.type(screen.getByLabelText(/Name/), 'carturesti carusel — late-night reading room')
    expect(screen.getByText(/Already on your list/)).toBeTruthy()
  })

  test('Plan is one tap from an open item', async () => {
    await open()
    await openEntry()
    await userEvent.click(screen.getByRole('button', { name: /Plan/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Plan it' })
    fireEvent.change(within(sheet).getByLabelText(/Planned/), { target: { value: '2027-02-03' } })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getAllByText(/3 February 2027/).length).toBeGreaterThan(0)
  })
})

describe('Wanderlist compact rows', () => {
  test('“Show as” → Compact drops the description and tags from the list, not from the item', async () => {
    await open()
    const desc = /spiral bookshop keeps a quiet/
    expect(within(rowFor(NAME)).getByText(desc)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Show as: Cards' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Compact' }))
    expect(within(rowFor(NAME)).queryByText(desc)).toBeNull()
    expect(within(rowFor(NAME)).getByRole('button', { name: 'Mark attended' })).toBeTruthy()
    await userEvent.click(openFor(NAME))
    expect(await screen.findByText(desc)).toBeTruthy()
  })
})

describe('feedback on every quick action', () => {
  const WALK = 'Guided walk — Bucharest’s Art Deco'

  test('Going says what it did, and Undo turns it back', async () => {
    await open()
    await userEvent.click(within(rowFor(WALK)).getByRole('button', { name: /^Mark as going/ }))
    const toast = screen.getByRole('status')
    expect(within(toast).getByText(/^Going — Guided walk/)).toBeTruthy()
    await userEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    expect(await within(rowFor(WALK)).findByRole('button', { name: /^Mark as going/ })).toBeTruthy()
  })

  test('a Going write that fails takes its toast back down and says why', async () => {
    await open()
    const store = await import('./store.js')
    const real = store.getClient()
    vi.spyOn(store, 'getClient').mockReturnValue({ ...real, updateEntry: async () => { throw new Error('Notion said no') } })
    await userEvent.click(within(rowFor(WALK)).getByRole('button', { name: /^Mark as going/ }))
    expect(await screen.findByText('Notion said no')).toBeTruthy()
    expect(screen.queryByText(/^Going — Guided walk/)).toBeNull()
  })

  test('tapping a tag says what the list now shows', async () => {
    await open()
    await userEvent.click(openFor(WALK))
    await userEvent.click(within(await screen.findByRole('region', { name: 'Tags' })).getByRole('button', { name: 'walk' }))
    const line = document.querySelector('.ct-narrow')
    expect(line.textContent).toMatch(/walk/)
    expect(document.querySelectorAll('.ct-open').length).toBeLessThan(7)
    await userEvent.click(within(line).getByRole('button', { name: 'Clear' }))
    expect(document.querySelector('.ct-narrow')).toBeNull()
    expect(document.querySelectorAll('.ct-open').length).toBe(7)
  })

  test('saving a new item says it was added', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: /Add something/ }))
    await userEvent.type(screen.getByLabelText(/^Name/), 'Night tram ride')
    await userEvent.click(screen.getByRole('button', { name: 'Add to list' }))
    expect(await within(screen.getByRole('status')).findByText(/Added — Night tram ride/)).toBeTruthy()
  })

  test('the first-visit key shows until Got it', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('button', { name: 'Got it' })).toBeNull()
    expect(localStorage.getItem('wanderlist_hint_seen')).toBe('1')
  })
})

describe('more at the same place', () => {
  const PLACE = 'Teatrul Odeon, Calea Victoriei 40-42, București'
  const seed = [
    { id: 'p1', name: 'Hamlet', place: PLACE, attended: false }, { id: 'p2', name: 'Livada de vișini', place: PLACE, attended: false },
    { id: 'p3', name: 'Seen last year', place: PLACE, attended: true }, { id: 'p4', name: 'Somewhere else', place: 'ARCUB', attended: false },
  ]
  test('says how many are still on the list there, shows only those, and leaves the keyboard down', async () => {
    const store = await import('./store.js')
    const real = store.getClient()
    vi.spyOn(store, 'getClient').mockReturnValue({ ...real, cached: () => seed, listEntries: async () => seed })
    render(<App />)
    await userEvent.click((await screen.findByText('Hamlet', { selector: '.ct-open *' })).closest('button'))
    await userEvent.click(screen.getByRole('button', { name: '1 more on your list here' }))
    const names = [...document.querySelectorAll('.ct-open')].map((n) => n.textContent)
    // The backlog there, never what you have been to.
    expect(names.sort()).toEqual(['Hamlet', 'Livada de vișini'])
    expect(document.activeElement?.tagName).not.toBe('INPUT')
  })
})
