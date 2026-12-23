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
