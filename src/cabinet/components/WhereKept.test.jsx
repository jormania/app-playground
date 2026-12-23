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
  expect(PARTS.filter((p) => !ON_DEVICE.includes(p)).map((p) => p.id)).toEqual(['inflow'])
})

it('InFlow is Notion’s, and the two that keep something here are not', () => {
  const notion = IN_NOTION.map((a) => a.src)
  expect(notion).toContain('inflow')
  render(<OnDevice />)
  const here = within(screen.getByRole('region', { name: 'Only on this device' }))
  expect(here.getByText('Daily Stoic').nextSibling.textContent).toMatch(/^commitments and notes/)
  expect(here.getByText('The Long Listen').nextSibling.textContent).toMatch(/not to restore from/)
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
