// @vitest-environment happy-dom
import { describe, it, test, expect, afterEach, vi } from 'vitest'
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

describe('the buttons at the foot of the page', () => {
  const foot = (over, props = {}) => {
    cleanup()
    view({ entry: { ...entry, attended: false, going: false, plannedDate: '2026-12-24', ...over }, onPlan: () => {}, onToggleGoing: () => {}, onToggleSkipped: () => {}, ...props })
    return [...document.querySelectorAll('.ct-pager .ct-btn')].map((b) => `${b.getAttribute('aria-label') ?? b.textContent.trim()}${b.hasAttribute('aria-pressed') ? `: ${b.getAttribute('aria-pressed') === 'true' ? 'on' : 'off'}` : ''}${b.classList.contains('ct-btn--on') ? ' (solid)' : ''}`)
  }
  it('are solid only when on, and never to suggest the next step', () => {
    expect(foot()).toEqual(['Change the date', 'Going: off', 'Skip: off'])
    expect(foot({ going: true })).toEqual(['Change the date', 'Going: on (solid)', 'Skip: off'])
    expect(foot({ going: true, attended: true })).toEqual(['When you went', 'Attended: on (solid)', 'Skipped: off'])
    expect(foot({ skipped: true })).toEqual(['Attended: off', 'Skipped: on (solid)'])
    expect(document.querySelector('.ct-pager .ct-btn--main')).toBeNull()
  })
  it('offer Going only with a day still to come', () => {
    expect(foot({ plannedDate: null })).toEqual(['Plan a date', 'Attended: off', 'Skip: off'])
    expect(foot({ plannedDate: '2026-12-01', going: true })).toEqual(['Change the date', 'Attended: off', 'Skip: off'])
  })
  it('hand the item over when tapped, and say "attended" above, not "going", once you have been', async () => {
    const onToggleGoing = vi.fn()
    foot({}, { onToggleGoing })
    await userEvent.click(screen.getByRole('button', { name: 'Going' }))
    expect(onToggleGoing.mock.calls[0][0].plannedDate).toBe('2026-12-24')
    foot({ going: true, attended: true })
    expect(document.querySelector('.ev-badges').textContent).toMatch(/^ ?attended · Thursday, 24 December/)
  })
})
