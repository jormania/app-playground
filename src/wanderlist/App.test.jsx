// @vitest-environment happy-dom
import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

const NAME = 'Cărturești Carusel — late-night reading room'

// Demo mode (no token) runs on fixtureClient.js, backed by localStorage — cleared per
// test so every one starts from the same seeded backlog.
beforeEach(() => { localStorage.clear() })
afterEach(cleanup)

async function open() {
  render(<App />)
  return screen.findByText(NAME, { selector: '.row-name' })
}

const rowFor = (name) => screen.getByText(name, { selector: '.row-name' }).closest('.entry-row')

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
    swipe(rowFor(NAME), 'right')
    await waitFor(() => expect(screen.queryByText(NAME, { selector: '.row-name' })).toBeNull())
    // The swipe didn't also open the entry: the list is still what's on screen.
    expect(screen.getByText(/curiosit/)).toBeTruthy()
    const toast = screen.getByRole('status')
    expect(within(toast).getByText(/Marked attended/)).toBeTruthy()
    await userEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(NAME, { selector: '.row-name' })).toBeTruthy()
  })

  test('swipe left opens Plan; saving a date shows it on the row without opening the entry', async () => {
    await open()
    swipe(rowFor(NAME), 'left')
    const sheet = await screen.findByRole('dialog', { name: 'Plan it' })
    fireEvent.change(within(sheet).getByLabelText(/Planned/), { target: { value: '2027-01-15' } })
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /going/ }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save plan' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const row = rowFor(NAME)
    expect(within(row).getByText(/going/)).toBeTruthy()
    expect(within(row).getByText(/15 Jan/)).toBeTruthy()
  })

  test('cancelling Plan changes nothing', async () => {
    await open()
    swipe(rowFor(NAME), 'left')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Plan it' })).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(rowFor(NAME)).queryByText(/planned|going/)).toBeNull()
  })

  test('a drag that starts on a rail button is a tap on that button, not a swipe', async () => {
    await open()
    const row = rowFor(NAME)
    const check = within(row).getByRole('button', { name: 'Mark attended' })
    fireEvent.pointerDown(check, { pointerId: 1, clientX: 200, clientY: 10, pointerType: 'touch', button: 0 })
    fireEvent.pointerMove(check, { pointerId: 1, clientX: 60, clientY: 10 })
    fireEvent.pointerUp(check, { pointerId: 1, clientX: 60, clientY: 10 })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('a plain tap still opens the entry', async () => {
    await open()
    await userEvent.click(rowFor(NAME))
    expect(await screen.findByRole('button', { name: /Mark attended/ })).toBeTruthy()
    expect(screen.queryByText(/curiosit/)).toBeNull()
  })

  test('the ✓ rail also offers Undo once the row drops off the Backlog', async () => {
    await open()
    await userEvent.click(within(rowFor(NAME)).getByRole('button', { name: 'Mark attended' }))
    await waitFor(() => expect(screen.queryByText(NAME, { selector: '.row-name' })).toBeNull())
    expect(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' })).toBeTruthy()
  })

  test('swipes can be turned off in Settings, leaving the row a plain tap target', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Settings/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Swipe on list cards/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    swipe(rowFor(NAME), 'right')
    // No swipe fired — the trailing click opened the entry instead, still unattended.
    expect(await screen.findByRole('button', { name: /Mark attended/ })).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
