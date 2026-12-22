// @vitest-environment happy-dom
import { test, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EntryView from './EntryView.jsx'

afterEach(cleanup)

const entry = {
  id: 'x', name: 'Lazos y trazos / Legături și tușe',
  description: 'Trei ilustratori spanioli și trei români în dialog.\n\nIntrare liberă.\n\n📡 Via Radar-B — menționat de Radio București FM.',
  category: 'art', tags: ['free', 'expo'], cost: 20,
  place: 'Institutul Cervantes București, Bd. Regina Elisabeta 38, sector 5, București',
  dateExpiring: '2026-12-18',
}
const view = (props = {}) => render(<EntryView entry={entry} today="2026-12-04" onBack={() => {}} onEdit={() => {}} onToggleAttended={() => {}} {...props} />)
const section = (label) => screen.getByRole('region', { name: label })

test('body, source, tags and place are separate sections', () => {
  view()
  const body = document.querySelector('.ev-body')
  expect([...body.querySelectorAll('p')].map(p => p.textContent)).toEqual(['Trei ilustratori spanioli și trei români în dialog.', 'Intrare liberă.'])
  expect(body.textContent).not.toMatch(/Radar-B/)
  expect(section('Source').textContent).toMatch(/Radar-B — menționat de Radio București FM/)
  expect(document.querySelector('.ev-kicker').textContent).toMatch(/art/)
  const tags = section('Tags')
  expect(within(tags).getByText('expo')).toBeTruthy()
  expect(within(tags).queryByText(/lei/)).toBeNull() // free: no price
  const where = section('Where')
  expect(where.querySelector('.ev-place-name').textContent).toBe('Institutul Cervantes București')
  expect(where.querySelector('.ev-place-address').textContent).toBe('Bd. Regina Elisabeta 38, sector 5, București')
  expect(where.querySelector('a').getAttribute('href')).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//)
})

test('sections with nothing to say are left out', () => {
  view({ entry: { id: 'y', name: 'Bare idea' } })
  expect(document.querySelector('.ev-section')).toBeNull()
  expect(document.querySelector('.ev-kicker')).toBeNull()
  expect(document.querySelector('.ev-body')).toBeNull()
})

test('chips and the place still filter the list', async () => {
  const onChip = vi.fn()
  view({ onChip })
  await userEvent.click(within(section('Tags')).getByRole('button', { name: /expo/ }))
  expect(onChip).toHaveBeenLastCalledWith('tags', 'expo')
  await userEvent.click(screen.getByRole('button', { name: /art/ }))
  expect(onChip).toHaveBeenLastCalledWith('category', 'art')
  // Nothing else there is still ahead: nothing to lead to.
  expect(screen.queryByRole('button', { name: /on your list here/ })).toBeNull()
  cleanup()
  view({ onChip, others: 2 })
  await userEvent.click(screen.getByRole('button', { name: '2 more on your list here' }))
  expect(onChip).toHaveBeenLastCalledWith('place', entry.place)
})
