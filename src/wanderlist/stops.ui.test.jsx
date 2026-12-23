// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ListView from './ListView.jsx'

afterEach(cleanup)

const today = '2026-12-23'
const show = (entries, props) => render(<ListView entries={entries.map((e) => ({ id: e.name, ...e }))} sort="day" today={today} onOpen={() => {}} onToggleAttended={() => {}} onToggleGoing={() => {}} {...props} />)
const row = (name) => screen.getByText(name, { selector: '.ct-open *' }).closest('.stop')
const circle = (name) => ['going', 'planned'].find((c) => row(name).classList.contains(c)) ?? null

it('only what is planned and still ahead has a circle, filled once you are going', async () => {
  const onToggleGoing = vi.fn()
  show([
    { name: 'Planned', plannedDate: '2026-12-24' }, { name: 'Going', plannedDate: '2026-12-24', going: true },
    { name: 'Ends', dateExpiring: '2026-12-24' }, { name: 'Someday' }, { name: 'Slipped', plannedDate: '2026-12-01' },
    { name: 'Been', plannedDate: '2026-12-24', going: true, attended: true },
  ], { onToggleGoing })
  expect(['Planned', 'Going', 'Ends', 'Someday', 'Slipped', 'Been'].map(circle)).toEqual(['planned', 'going', null, null, null, null])
  // Every circle can be tapped, and nothing else can.
  expect(document.querySelectorAll('.stop__go').length).toBe(2)
  await userEvent.click(row('Planned').querySelector('.stop__go'))
  expect(onToggleGoing.mock.calls[0][0].name).toBe('Planned')
  expect([...document.querySelectorAll('.day')].map((d) => d.classList.contains('day--stops'))).toEqual([true, false, false, false])
})

it('the line runs from the first circle of a day to the last', () => {
  const on = { plannedDate: '2026-12-24' }
  show([{ name: 'A', ...on }, { name: 'B', dateExpiring: '2026-12-24' }, { name: 'C', ...on }, { name: 'D', dateExpiring: '2026-12-24' }, { name: 'Alone', plannedDate: '2026-12-26' }])
  expect(['A', 'B', 'C', 'D', 'Alone'].map((n) => row(n).className)).toEqual(['stop planned line line--from', 'stop line', 'stop planned line line--to', 'stop', 'stop planned'])
})

it('what you missed your day for but can still catch has its own group, the first to close first', async () => {
  const onPlan = vi.fn()
  show([
    { name: 'El Greco', plannedDate: '2026-12-01', dateExpiring: '2027-02-28' }, { name: 'Totul', plannedDate: '2026-12-19', dateExpiring: '2026-12-27' },
    { name: 'Closed', plannedDate: '2026-12-01', dateExpiring: '2026-12-20' }, { name: 'Ahead', plannedDate: '2026-12-26', dateExpiring: '2027-01-10' }, { name: 'Ends', dateExpiring: '2026-12-27' },
  ], { onPlan })
  const group = screen.getByText('Still on').closest('.day')
  expect([...group.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Totul', 'El Greco'])
  // Where the week strip's mark for a last day leads.
  expect(row('Totul').dataset.last).toBe('2026-12-27')
  expect(row('Ends').dataset.last).toBeUndefined()
  const again = screen.getAllByRole('button', { name: 'Pick a new date' })
  expect(again.length).toBe(2)
  await userEvent.click(again[0])
  expect(onPlan.mock.calls[0][0].name).toBe('Totul')
})

it('what is over asks what happened, on the row; what is done has neither question nor circle', async () => {
  const onToggleSkipped = vi.fn(), onToggleAttended = vi.fn()
  show([{ name: 'Slipped', plannedDate: '2026-12-01', cost: 40 }, { name: 'Ahead', plannedDate: '2026-12-26' },
    { name: 'Not that one', plannedDate: '2026-12-27', going: true, skipped: true }, { name: 'Been', plannedDate: '2026-12-02', attended: true, cost: 80, paid: 160 }], { onToggleSkipped, onToggleAttended })
  await userEvent.click(screen.getByRole('button', { name: 'Skipped' }))
  await userEvent.click(screen.getByRole('button', { name: 'Attended' }))
  expect([onToggleSkipped.mock.calls[0][0].name, onToggleAttended.mock.calls[0][0].name]).toEqual(['Slipped', 'Slipped'])
  // The round ✓ would be a second Attended there.
  expect(row('Slipped').querySelector('.ct-yes')).toBeNull()
  // Nor has anyone been to what is still to come.
  expect(row('Ahead').querySelector('.ct-yes')).toBeNull()
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent).slice(-3)).toEqual(['Past1', 'Attended1', 'Skipped1'])
  expect(circle('Not that one')).toBeNull()
  expect(row('Not that one').textContent).toContain('skipped')
  expect(row('Been').textContent).toContain('paid 160 lei')
})

it('a listed price is only for what is still open; free is free, whatever was noted', () => {
  show([{ name: 'Open', cost: 80 }, { name: 'Gift', cost: 80, paid: 0 }, { name: 'Done', cost: 80, attended: true }, { name: 'Free', tags: ['free'], paid: 0, attended: true }])
  expect(['Open', 'Gift', 'Done', 'Free'].map((n) => row(n).querySelector('.ct-price')?.textContent ?? null)).toEqual(['80 lei', 'paid nothing', null, 'free'])
})
