// @vitest-environment happy-dom
// Keyboard and screen-reader behaviour: the calendar's day boxes, the agenda and list
// cards (one open-button each, other controls independent), the menus and the modal.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, within, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import CalendarView, { dayLabel } from './CalendarView.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

beforeEach(() => {
  localStorage.clear()
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const TODAY = '2026-12-04'
const ENTRIES = [
  { id: 'a', name: 'Expo', plannedDate: '2026-12-04', going: true, tickets: [{ name: 't.pdf', url: 'x' }] },
  { id: 'b', name: 'Talk', plannedDate: '2026-12-04', link: 'https://example.com' },
  { id: 'c', name: 'Fair', dateExpiring: '2026-12-10' },
]
const day = (key) => document.querySelector(`[data-day="${key}"]`)

describe('calendar day labels', () => {
  test('a day says its date, today, and every marker in words', () => {
    expect(dayLabel('2026-12-04', { planned: 2, going: 1, expiring: 1, tickets: 1 }, { today: true }))
      .toBe('Friday, 4 December 2026, today — 2 planned (1 going), 1 expiring, tickets on file')
    expect(dayLabel('2026-12-05', { planned: 1, going: 1, expiring: 0, tickets: 0 })).toBe('Saturday, 5 December 2026 — 1 planned (going)')
    expect(dayLabel('2026-12-06', { planned: 2, going: 2, expiring: 0, tickets: 0 })).toBe('Sunday, 6 December 2026 — 2 planned (all going)')
    expect(dayLabel('2026-12-07', undefined)).toBe('Monday, 7 December 2026')
  })

  test('today is aria-current, the selection is aria-pressed, and the counts are in the name', () => {
    render(<CalendarView entries={ENTRIES} today={TODAY} onOpen={() => {}} onChip={() => {}} />)
    const t = day(TODAY)
    expect(t.getAttribute('aria-current')).toBe('date')
    expect(t.getAttribute('aria-pressed')).toBe('true')
    expect(t.getAttribute('aria-label')).toBe('Friday, 4 December 2026, today — 2 planned (1 going), tickets on file')
    expect(day('2026-12-10').getAttribute('aria-label')).toBe('Thursday, 10 December 2026 — 1 expiring')
    expect(day('2026-12-10').getAttribute('aria-current')).toBeNull()
    expect(day('2026-12-10').getAttribute('aria-pressed')).toBe('false')
  })

  test('only one day is in the Tab order, and it survives paging to another month', async () => {
    render(<CalendarView entries={ENTRIES} today={TODAY} onOpen={() => {}} onChip={() => {}} />)
    expect(document.querySelectorAll('.cal-cell[tabindex="0"]')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Next month' }))
    const tabbable = document.querySelectorAll('.cal-cell[tabindex="0"]')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0].dataset.day).toBe('2027-01-01')
  })

  test('arrow keys move the selection by day and week, across the month edge', async () => {
    render(<CalendarView entries={ENTRIES} today={TODAY} onOpen={() => {}} onChip={() => {}} />)
    day(TODAY).focus()
    fireEvent.keyDown(day(TODAY), { key: 'ArrowRight' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2026-12-05'))
    fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2026-12-12'))
    fireEvent.keyDown(document.activeElement, { key: 'PageDown' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2027-01-12'))
    expect(screen.getByRole('heading', { name: /January 2027/ })).toBeTruthy()
    // Home/End stay within the Monday-first week.
    fireEvent.keyDown(document.activeElement, { key: 'Home' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2027-01-11'))
    fireEvent.keyDown(document.activeElement, { key: 'End' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2027-01-17'))
  })

  test('PageDown from the 31st lands on the last day of a shorter month', async () => {
    render(<CalendarView entries={[]} today="2027-01-31" onOpen={() => {}} onChip={() => {}} />)
    day('2027-01-31').focus()
    fireEvent.keyDown(day('2027-01-31'), { key: 'PageDown' })
    await waitFor(() => expect(document.activeElement?.dataset.day).toBe('2027-02-28'))
  })
})

describe('agenda cards', () => {
  test('the name is a real button; the link is a separate control; nothing nests', async () => {
    const onOpen = vi.fn()
    render(<CalendarView entries={ENTRIES} today={TODAY} onOpen={onOpen} onChip={() => {}} />)
    const card = screen.getByText('Talk', { selector: '.agenda-name' }).closest('.agenda-card')
    expect(card.getAttribute('role')).toBeNull()
    expect(card.getAttribute('tabindex')).toBeNull()
    // No interactive element sits inside another.
    for (const el of card.querySelectorAll('button, a')) {
      expect(el.parentElement.closest('button, a')).toBeNull()
    }
    const openBtn = within(card).getByRole('button', { name: 'Talk' })
    openBtn.focus()
    await userEvent.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledTimes(1)
    await userEvent.keyboard(' ')
    expect(onOpen).toHaveBeenCalledTimes(2)
    // The link works on its own and doesn't open the card.
    const link = within(card).getByTitle('Open link')
    link.addEventListener('click', e => e.preventDefault()) // don't let happy-dom navigate
    fireEvent.click(link)
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
})

describe('list rows', () => {
  test('a row holds no nested controls and opens from its name with Enter', async () => {
    render(<App />)
    const name = await screen.findByText(/Cărturești Carusel/, { selector: '.ct-open *' })
    const row = name.closest('.entry-row')
    expect(row.getAttribute('role')).toBeNull()
    for (const el of row.querySelectorAll('button, a')) {
      expect(el.parentElement.closest('button, a')).toBeNull()
    }
    name.closest('button').focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeTruthy()
  })
})

describe('menus', () => {
  test('Show as: opens onto the active option, arrows move, Escape closes and returns focus', async () => {
    render(<App />)
    await screen.findByText(/Cărturești Carusel/, { selector: '.ct-open *' })
    const trigger = screen.getByRole('button', { name: /^Show as/ })
    await userEvent.click(trigger)
    const active = document.activeElement
    expect(active.getAttribute('role')).toBe('menuitemradio')
    expect(active.getAttribute('aria-checked')).toBe('true')
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).not.toBe(active)
    expect(document.activeElement.getAttribute('role')).toMatch(/^menuitem/)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
    expect(document.activeElement).toBe(trigger)
  })
})

describe('the filter sheet', () => {
  test('the order is chosen there, and Escape gives focus back to the funnel', async () => {
    render(<App />)
    await screen.findByText(/Cărturești Carusel/, { selector: '.ct-open *' })
    const trigger = screen.getByRole('button', { name: 'Filter' })
    await userEvent.click(trigger)
    const order = within(screen.getByRole('group', { name: 'Order' }))
    const other = order.getAllByRole('button').find((o) => o.getAttribute('aria-pressed') === 'false')
    await userEvent.click(other)
    expect(other.getAttribute('aria-pressed')).toBe('true')
    // In any other order there are no days to head.
    expect(document.querySelectorAll('.list .day')).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })
})

describe('modal', () => {
  test('Settings: Escape closes it and focus goes back to the ⋯ button', async () => {
    render(<App />)
    await screen.findByText(/Cărturești Carusel/, { selector: '.ct-open *' })
    const more = screen.getByRole('button', { name: 'More' })
    await userEvent.click(more)
    await userEvent.click(screen.getByRole('menuitem', { name: /Settings/ }))
    const dialog = await screen.findByRole('dialog', { name: /Settings/ })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(more)
  })

  test('a click on the scrim closes it; a click inside does not', async () => {
    render(<App />)
    await screen.findByText(/Cărturești Carusel/, { selector: '.ct-open *' })
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Settings/ }))
    const dialog = await screen.findByRole('dialog', { name: /Settings/ })
    await userEvent.click(dialog)
    expect(screen.getByRole('dialog')).toBeTruthy()
    await userEvent.click(dialog.parentElement)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
