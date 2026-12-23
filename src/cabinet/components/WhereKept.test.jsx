// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { APPS } from '../../apps-registry.js'
import { PARTS } from '../lib/allBackups'
import { IN_NOTION, KEEP_NOTHING, ON_DEVICE } from '../lib/whereKept'
import { InNotion, OnDevice, Scope } from './WhereKept'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('every app is in one list, and only one', () => {
  const rooms = ON_DEVICE.filter((p) => APPS.some((a) => a.src === p.id)).map((p) => p.title)
  expect([...IN_NOTION, ...KEEP_NOTHING].map((a) => a.title).concat(rooms).sort()).toEqual(APPS.map((a) => a.title).sort())
  // Whatever isn't Notion's is in the backup the page points to.
  expect(PARTS.filter((p) => !ON_DEVICE.includes(p)).map((p) => p.id)).toEqual(PARTS.map((p) => p.id).filter((id) => ['inflow', 'long-listen', 'long-listen-side', 'daily-stoic', 'law-of-the-day', 'lexi5', 'mat-days'].includes(id)))
})

it('what is kept in Notion as well is Notion’s, and only the rest is only here', () => {
  expect(IN_NOTION.map((a) => a.src)).toEqual(expect.arrayContaining(['inflow', 'long-listen', 'daily-stoic', 'law-of-the-day', 'lexi5', 'mat-days']))
  render(<OnDevice />)
  const here = within(screen.getByRole('region', { name: 'Only on this device' }))
  expect(here.getByText('Tempo')).toBeTruthy()
  expect(here.queryByText(/The Long Listen|Lexi5/)).toBeNull()
})

it('says when InFlow is keeping its data here after all', () => {
  render(<><InNotion /><Scope /></>)
  expect(screen.getByText(/The Cabinet, Daily Stoic, InFlow, KeyPath/)).toBeTruthy()
  expect(screen.getByText(/InFlow isn’t using Notion on this device/)).toBeTruthy()
  cleanup()
  localStorage.setItem('inflow:settings', JSON.stringify({ mode: 'notion', notionToken: 'ntn_x', incomeDbId: 'a'.repeat(32) }))
  render(<><InNotion /><Scope /></>)
  expect(screen.getByText(/The Cabinet, Daily Stoic, KeyPath.*Tempo, The Long Listen \(both rooms\), Touch Grass/)).toBeTruthy()
  expect(screen.queryByText(/InFlow isn’t using Notion/)).toBeNull()
})

it('says which apps with a copy in Notion are only here, and keeps them in the backup either way', () => {
  render(<><InNotion /><Scope /></>)
  expect(screen.getByText(/Not connected on this device.*Daily Stoic, Law of the Day, Lexi5, Mat Days and The Long Listen/)).toBeTruthy()
  cleanup()
  const page = 'a'.repeat(32)
  localStorage.setItem('long-listen:settings', JSON.stringify({ notionToken: 'ntn_x', notionPage: page }))
  localStorage.setItem('notion-copy:lexi5', JSON.stringify({ token: 'ntn_x', page }))
  localStorage.setItem('notion-copy:mat-days', JSON.stringify({ token: '', page }))
  localStorage.setItem('daily-stoic:notion-token', 'ntn_x') // its reflections, with no page for the copy
  render(<><InNotion /><Scope /></>)
  expect(screen.getByText(/^Lexi5 and The Long Listen work from this device and keep a full copy/)).toBeTruthy()
  expect(screen.getByText(/Not connected on this device.*: Daily Stoic, Law of the Day and Mat Days\./)).toBeTruthy()
  expect(screen.getByText(/In the backup/).parentElement.textContent).toMatch(/Daily Stoic.*Lexi5.*Mat Days.*The Long Listen \(both rooms\)/)
})
