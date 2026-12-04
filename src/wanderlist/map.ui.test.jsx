// @vitest-environment happy-dom
import { test, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MapModal from './MapModal.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

afterEach(() => { cleanup(); __resetBackToClose() })
const entries = [
  { id: 'a', name: 'Expo', place: 'MNAR', dateExpiring: '2026-12-10' },
  { id: 'b', name: 'Film', place: 'Cinema Pro', placeUrl: 'javascript:alert(1)' },
  { id: 'c', name: 'Walk' },
]

test('one tap selects; opening is the explicit button; double-click no longer opens', async () => {
  const onOpen = vi.fn(), onClose = vi.fn()
  render(<MapModal entries={entries} today="2026-12-04" onOpen={onOpen} onClose={onClose} />)
  const film = screen.getByRole('button', { name: /^Film/ })
  expect(screen.getByRole('button', { name: /^Expo/ }).getAttribute('aria-pressed')).toBe('true')
  await userEvent.click(film)
  expect(film.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByTitle('Map — Cinema Pro')).toBeTruthy()
  fireEvent.doubleClick(film)
  expect(onOpen).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Open “Film”' }))
  expect(onOpen).toHaveBeenCalledWith(entries[1])
})

test('says how many entries have no place, and handles an unusable place URL', () => {
  render(<MapModal entries={entries} today="2026-12-04" onOpen={() => {}} onClose={() => {}} />)
  expect(screen.getByText(/1 entry has no place yet/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^Film/ }))
  for (const a of document.querySelectorAll('a')) expect(a.getAttribute('href')).not.toMatch(/^javascript:/)
})

test('empty state when nothing has a place', () => {
  render(<MapModal entries={[{ id: 'c', name: 'Walk' }]} today="2026-12-04" onOpen={() => {}} onClose={() => {}} />)
  expect(screen.getByText(/Nothing with a place to map yet/)).toBeTruthy()
})
