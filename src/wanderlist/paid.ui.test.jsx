// @vitest-environment happy-dom
// From a price to money spent, in the app itself (demo list): what the Paid line writes, and what going through the
// attended ones changes.
import { afterEach, beforeEach, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { todayKey } from './dates.js'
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

test('anything can be paid for, with no ticket, price or date; only a free thing is not asked', async () => {
  await start([{ id: 'Idea' }, { id: 'Free', plannedDate: '2099-01-10', tags: ['free'] }])
  await open('Free')
  expect(screen.queryByText('Add what you paid')).toBeNull()
  await press('Back')
  await open('Idea')
  await press('Add what you paid')
  await userEvent.type(screen.getByLabelText(/Paid in all/), '1.200 lei')
  await press('Save', within(screen.getByRole('dialog')))
  await waitFor(() => expect(saved('Idea').paid).toBe(1200))
  // Given a day, it is something you are going to: it is paid for.
  await press('Plan a date')
  const plan = within(screen.getByRole('dialog'))
  fireEvent.change(plan.getByLabelText(/Planned/), { target: { value: '2099-01-10' } })
  await press('Save plan', plan)
  await waitFor(() => expect(saved('Idea')).toMatchObject({ plannedDate: '2099-01-10', going: true }))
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
  expect(screen.getByText(/1 to check/)).toBeTruthy()
})

test('something free from before is only asked whether you went, and not again', async () => {
  await start([{ id: 'Walk', attended: true, tags: ['free'], plannedDate: '2026-05-01' }])
  await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
  await press('Go through it')
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.queryByLabelText(/Paid in all/)).toBeNull()
  await press('Save and next', sheet)
  await waitFor(() => expect(saved('Walk')).toMatchObject({ attended: true, paid: 0 }))
  expect(screen.queryByText(/to check/)).toBeNull()
})

test('the day you went can be put right, and is never one to come', async () => {
  await start([{ id: 'Expo', attended: true, going: true, cost: 30 }])
  await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
  await open('Expo')
  await press('When you went')
  const sheet = within(screen.getByRole('dialog'))
  await press('Yesterday', sheet)
  await press('Save', sheet)
  await waitFor(() => expect(saved('Expo').plannedDate).toBeTruthy())
  expect(saved('Expo').plannedDate < todayKey()).toBe(true)
  expect(saved('Expo')).toMatchObject({ attended: true, going: true })
})

test('skipped, then given a day to come in the editor, it is back on the list', async () => {
  await start([{ id: 'Late', skipped: true, plannedDate: '2020-01-10' }])
  await userEvent.click(screen.getByRole('tab', { name: 'Done' }))
  await open('Late')
  await press('Edit')
  fireEvent.change(screen.getByLabelText(/Planned/), { target: { value: '2099-01-10' } })
  await press('Save changes')
  await waitFor(() => expect(saved('Late')).toMatchObject({ skipped: false, plannedDate: '2099-01-10' }))
})

test('the first ticket on something ahead marks you as going; taken out again, it does not', async () => {
  await start([{ id: 'Gig', plannedDate: '2099-01-10' }])
  await open('Gig')
  await press('Edit')
  const file = new File(['x'], 'ticket.pdf', { type: 'application/pdf' })
  await userEvent.upload([...document.querySelectorAll('input[type=file]')].find((i) => i.multiple), file)
  expect(await screen.findByText(/marked as going/)).toBeTruthy()
  expect(screen.getByLabelText(/decided I'm going/).checked).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: /Remove.*ticket/i }))
  expect(screen.getByLabelText(/decided I'm going/).checked).toBe(false)
})

test('skipped in the list, Undo brings it back', async () => {
  await start([{ id: 'Gone', plannedDate: '2020-01-10' }, { id: 'Other' }])
  await press('Skipped')
  await waitFor(() => expect(saved('Gone').skipped).toBe(true))
  await press('Undo')
  await waitFor(() => expect(saved('Gone').skipped).toBe(false))
})
