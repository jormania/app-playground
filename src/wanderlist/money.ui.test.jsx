// @vitest-environment happy-dom
// The money, kept to the side (2026-12-30): a clause beside the calendar's month, and a folded part of the Stats page.
// And the Stats page itself: the week first, every row leading somewhere.
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import CalendarView from './CalendarView.jsx'
import StatsPage from './StatsPage.jsx'
import { todayKey } from './dates.js'

afterEach(cleanup)

const today = todayKey()
const month = today.slice(0, 7)
const later = (() => { const [y, m] = month.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` })()
const list = [
  { id: 'a', name: 'A play', category: 'play', attended: true, plannedDate: `${month}-01`, paid: 120, tags: [] },
  { id: 'b', name: 'Another play', category: 'play', attended: true, plannedDate: `${month}-01`, paid: 80, tags: [] },
  { id: 'c', name: 'A concert', category: 'concert', going: true, plannedDate: `${later}-10`, paid: 150, tags: [] },
  { id: 'd', name: 'Tonight', category: 'concert', going: true, plannedDate: today, plannedTime: '19:30', tags: [] },
]
const page = (props = {}) => render(
  <StatsPage entries={list} today={today} onBack={() => {}} onOpen={() => {}} onChip={() => {}} onTab={() => {}} onReview={() => {}} {...props} />,
)

test('the calendar says what the month cost, and nothing for a month with no money', () => {
  render(<CalendarView entries={list} today={today} onOpen={() => {}} onChip={() => {}} />)
  expect(document.querySelector('.cal-money')?.textContent).toBe(' · 200 lei spent')
  cleanup()
  render(<CalendarView entries={[]} today={today} onOpen={() => {}} onChip={() => {}} />)
  expect(document.querySelector('.cal-money')).toBeNull()
})

test('Stats opens on the week: what you are going to today leads, and opens', () => {
  const onOpen = vi.fn()
  page({ onOpen })
  const heads = [...document.querySelectorAll('.sp-head, .sp-fold > summary')].map(h => h.textContent)
  expect(heads[0]).toBe('This week')
  expect(heads.at(-1)).toMatch(/^What you paid/)
  const week = screen.getByRole('region', { name: 'This week' })
  fireEvent.click(within(week).getByRole('button', { name: /Tonight/ }))
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'd' }))
})

test('the money is folded shut, and holds this month, one outing on average and what is paid ahead', () => {
  page()
  const fold = document.querySelector('.sp-fold')
  expect(fold.open).toBe(false)
  expect(fold.querySelector('summary').textContent).toMatch(/200 lei in all/)
  expect(within(fold).getByText(/: 200 lei spent\./)).toBeTruthy()
  expect(within(fold).getByText('one outing, on average')).toBeTruthy()
  expect(within(fold).getByText('100 lei')).toBeTruthy()
  expect(within(fold).getByText('already paid for, ahead')).toBeTruthy()
})

test('a figure opens its tab', () => {
  const onTab = vi.fn()
  page({ onTab })
  const figures = document.querySelector('.sp-figures')
  fireEvent.click(within(figures).getByRole('button', { name: /going/ }))
  expect(onTab).toHaveBeenCalledWith('going')
})

test('where shows the five busiest venues, by name, and the rest under one line', () => {
  const open = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `x${i}`, place: `Venue ${i}, Str. Lungă ${i}, București`, tags: [] }))
  page({ entries: open })
  const where = screen.getByText('where').closest('.sp-bars')
  expect(where.querySelectorAll('li')).toHaveLength(5)
  expect(where.textContent).not.toMatch(/Str\. Lungă/)
  fireEvent.click(within(where).getByRole('button', { name: /All 9 places/ }))
  expect(where.querySelectorAll('li')).toHaveLength(9)
  expect(within(where).getByRole('button', { name: /Fewer/ }).getAttribute('aria-expanded')).toBe('true')
})

test('what is past its date is counted in plain words, singular and plural', () => {
  const past = (n) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, name: `Late ${i}`, plannedDate: '2020-01-01', tags: [] }))
  page({ entries: past(1) })
  expect(screen.getByText(/^1 open thing is past its date\./)).toBeTruthy()
  cleanup()
  page({ entries: past(11) })
  expect(screen.getByText(/^11 open things are past their date\./)).toBeTruthy()
})
