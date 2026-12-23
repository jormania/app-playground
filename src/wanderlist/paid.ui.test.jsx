// @vitest-environment happy-dom
// From a price to money spent, in the app itself (demo list): what the Paid line writes, and what going through the
// attended ones changes.
import { afterEach, beforeEach, expect, test } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

const KEY = 'wanderlist_fixture_entries'
const saved = (id) => JSON.parse(localStorage.getItem(KEY)).find((e) => e.id === id)
const start = async (list) => {
  localStorage.setItem(KEY, JSON.stringify(list.map((e) => ({ tags: [], name: e.id, attended: false, going: false, ...e }))))
  render(<App />)
  await waitFor(() => expect(document.querySelector('.entry-row, .empty')).toBeTruthy())
}
const open = async (name) => { await userEvent.click(screen.getByText(name, { selector: '.ct-open *' }).closest('button')); await screen.findByRole('button', { name: 'Edit' }) }
const press = (name, at = screen) => userEvent.click(at.getByRole('button', { name }))

beforeEach(() => { localStorage.clear(); __resetBackToClose(); window.history.replaceState(null, '') })
afterEach(cleanup)

test('two tickets for something ahead: the sum, and Going; off again, it stays off', async () => {
  await start([{ id: 'Hamlet', plannedDate: '2099-01-10', cost: 80 }])
  await open('Hamlet')
  await press('Add what you paid')
  await press('2 tickets · 160 lei')
  await press('Save', within(screen.getByRole('dialog')))
  await waitFor(() => expect(saved('Hamlet')).toMatchObject({ paid: 160, going: true, cost: 80 }))
  // The button and the line say it: nothing pops up.
  expect(screen.queryByText(/Undo/)).toBeNull()
  await press('Going')
  await press(/^Paid 160 lei/)
  const sum = screen.getByLabelText(/Paid in all/)
  await userEvent.clear(sum)
  await userEvent.type(sum, '120,50')
  await press('Save', within(screen.getByRole('dialog')))
  await waitFor(() => expect(saved('Hamlet')).toMatchObject({ paid: 120.5, going: false }))
})

test('noted by mistake and emptied, it is not noted, rather than nothing paid', async () => {
  await start([{ id: 'Expo', plannedDate: '2020-01-10', cost: 30, paid: 30 }])
  await open('Expo')
  await press(/^Paid 30 lei/)
  await userEvent.clear(screen.getByLabelText(/Paid in all/))
  await press('Save', within(screen.getByRole('dialog')))
  await waitFor(() => expect(saved('Expo').paid).toBeNull())
  expect(saved('Expo').going).toBe(false) // its day has passed
})

test('a bare idea or a free thing is not asked about money', async () => {
  await start([{ id: 'Idea' }, { id: 'Free', plannedDate: '2099-01-10', tags: ['free'] }])
  for (const name of ['Idea', 'Free']) {
    await open(name)
    expect(screen.queryByText('Add what you paid')).toBeNull()
    await press('Back')
  }
})

test('attended and skipped are never both, and skipping leaves the backlog', async () => {
  await start([{ id: 'Play', plannedDate: '2020-01-10' }, { id: 'Other' }])
  await open('Play')
  await press('Attended')
  await waitFor(() => expect(saved('Play').attended).toBe(true))
  await press('Skipped')
  await waitFor(() => expect(saved('Play')).toMatchObject({ attended: false, skipped: true }))
  await press('Back')
  expect(screen.queryByText('Play', { selector: '.ct-open *' })).toBeNull()
  await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
  expect(screen.getByText('Play', { selector: '.ct-open *' })).toBeTruthy()
})

test('going through what was attended: went and paid for two, never went, and later', async () => {
  await start([{ id: 'A', attended: true, cost: 80, plannedDate: '2020-03-01' }, { id: 'B', attended: true, cost: 50, plannedDate: '2020-02-01' }, { id: 'C', attended: true, plannedDate: '2020-01-01' }])
  await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
  await press('Go through them')
  const sheet = within(screen.getByRole('dialog'))
  // Attended with no amount says nothing new, so it can't be saved, only left for later.
  expect(sheet.getByRole('button', { name: 'Save and next' }).disabled).toBe(true)
  await press('2 tickets · 160 lei', sheet)
  await press('Save and next', sheet)
  await press('Skipped', sheet)
  await press('Save and next', sheet)
  await press('Later', sheet)
  expect(sheet.getByText('That was the last one.')).toBeTruthy()
  await waitFor(() => expect(saved('B')).toMatchObject({ attended: false, skipped: true }))
  expect(saved('A')).toMatchObject({ attended: true, paid: 160 })
  expect(saved('C').paid).toBeUndefined()
  await press('Close', { getByRole: (r, o) => sheet.getAllByRole(r, o).at(-1) })
  await act(async () => {})
  expect(screen.getByText(/1 attended thing has/)).toBeTruthy()
})
