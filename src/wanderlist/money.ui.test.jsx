// @vitest-environment happy-dom
// The money, kept to the side (2026-12-30): a clause beside the calendar's month, and three quiet parts of Stats.
import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import CalendarView from './CalendarView.jsx'
import StatsModal from './StatsModal.jsx'
import { todayKey } from './dates.js'

afterEach(cleanup)

const today = todayKey()
const month = today.slice(0, 7)
const later = (() => { const [y, m] = month.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` })()
const list = [
  { id: 'a', name: 'A play', category: 'play', attended: true, plannedDate: `${month}-01`, paid: 120, tags: [] },
  { id: 'b', name: 'Another play', category: 'play', attended: true, plannedDate: `${month}-01`, paid: 80, tags: [] },
  { id: 'c', name: 'A concert', category: 'concert', going: true, plannedDate: `${later}-10`, paid: 150, tags: [] },
]

test('the calendar says what the month cost, and nothing for a month with no money', () => {
  render(<CalendarView entries={list} today={today} onOpen={() => {}} onChip={() => {}} />)
  expect(document.querySelector('.cal-money')?.textContent).toBe('200 lei spent')
  render(<CalendarView entries={[]} today={today} onOpen={() => {}} onChip={() => {}} />)
  expect(document.querySelectorAll('.cal-money')).toHaveLength(1)
})

test('Stats: this month, one outing on average, and what is already paid for ahead', () => {
  render(<StatsModal entries={list} onClose={() => {}} onChip={() => {}} onReview={() => {}} />)
  expect(screen.getByText(/: 200 lei spent\./)).toBeTruthy()
  expect(screen.getByText('one outing, on average')).toBeTruthy()
  expect(screen.getByText('100 lei')).toBeTruthy()
  expect(screen.getByText('already paid for, ahead')).toBeTruthy()
  expect(screen.getByText('1 thing')).toBeTruthy()
})
