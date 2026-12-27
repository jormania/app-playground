// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { APPS } from '../../apps-registry.js'
import { saveClaudeKey, saveOwnClaudeKey } from '../../shared/claudeKey'
import { saveSharedNotionToken } from '../../shared/notionShared'
import { PARTS } from '../lib/allBackups'
import { NOTHING, ONE_LOOK, SHARED_DATABASES, glance } from '../lib/glance'
import { THEMED } from '../lib/appThemes'
import { Glance, Scope, Shared } from './Glance'

const page = 'a'.repeat(32)
const row = (id) => glance().find((r) => r.id === id)
const set = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(cleanup)

it('has every app once: in the table, or named as having nothing', () => {
  const statics = APPS.filter((a) => a.kind === 'static' && a.title.startsWith('Touch Grass')).map((a) => a.title)
  expect(statics).toHaveLength(3)
  expect([...glance().map((r) => r.title), ...NOTHING, ...statics].sort()).toEqual(APPS.map((a) => a.title).sort())
})

it('never leaves out of the backup something that is only here', () => {
  const here = glance().filter((r) => r.onlyHere)
  expect(here.filter((r) => !r.backup)).toEqual([])
  expect(here.map((r) => r.id)).toEqual(expect.arrayContaining(['tempo', 'yoru', 'keypath', 'lexi5', 'inflow']))
  // And nothing in the backup is missing from the table but the Cabinet's own parts.
  const ids = PARTS.map((p) => p.id).filter((id) => !['cabinet', 'spending', 'long-listen-side', 'long-listen-back'].includes(id)).sort()
  expect(glance().filter((r) => r.backup).map((r) => r.id).sort()).toEqual(ids)
})

it('says how each app stands with Notion on this device', () => {
  expect(row('lexi5')).toMatchObject({ notion: { kind: 'copy', on: false }, onlyHere: true })
  saveSharedNotionToken('ntn_all')
  set('notion-copy:lexi5', { token: 'ntn_all', page })
  expect(row('lexi5')).toMatchObject({ notion: { kind: 'copy', on: true }, onlyHere: false, backup: { on: true } })
  // Connected for its reflections only: its commitments are still nowhere else.
  set('daily-stoic:notion-token', 'ntn_own')
  expect(row('daily-stoic')).toMatchObject({ notion: { kind: 'data', on: true }, onlyHere: true })
  expect(row('daily-stoic').notion.text).toMatch(/Reflections\. The rest is only on this device.*token of its own/)
  set('daily-stoic:copy-page', page)
  expect(row('daily-stoic').onlyHere).toBe(false)
  set('inflow:settings', { mode: 'notion', notionToken: 'ntn_all', incomeDbId: page })
  expect(row('inflow')).toMatchObject({ notion: { kind: 'data', on: true }, onlyHere: false, backup: null })
  set('wanderlist_token', 'ntn_all')
  expect(row('wanderlist').notion.text).toBe('Findings (shared with Marquee and Radar-B). On the Cabinet’s token.')
})

it('names the databases more than one app opens', () => {
  expect(SHARED_DATABASES.map((d) => [d.label, [...d.apps].sort()])).toEqual([['Findings', ['Marquee', 'Radar-B', 'Wanderlist']]])
})

it('says whose Claude key an app is on, and follows a change', () => {
  render(<Glance />)
  fireEvent.click(screen.getByRole('button', { name: 'Silva' }))
  expect(screen.getByText('No key on this device yet.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Silva' }))
  saveClaudeKey('sk-ant-a'); saveOwnClaudeKey('lexi5', 'sk-ant-b')
  expect(row('silva').claude.text).toBe('On the shared key.')
  expect(row('lexi5').claude.text).toBe('On a key of its own.')
  expect(document.body.textContent).not.toContain('sk-ant')
})

it('opens a row to say it in words, and can show only some apps', () => {
  render(<Glance />)
  const tempo = screen.getByRole('button', { name: 'Tempo' })
  fireEvent.click(tempo)
  expect(tempo.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByText('routines and setups.')).toBeTruthy()
  expect(screen.getByText(/is nowhere else/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Open Tempo' }).getAttribute('href')).toBe('/tempo-react.html')
  fireEvent.click(screen.getByRole('radio', { name: /^Only here/ }))
  expect(screen.queryByRole('button', { name: 'Loom' })).toBeNull()
  expect(within(screen.getByRole('table')).getByRole('button', { name: 'Yoru' })).toBeTruthy()
})

it('explains only the marks on screen', () => {
  render(<Glance />)
  expect(screen.getByText('not in use here')).toBeTruthy()
  expect(screen.queryByText('data in Notion')).toBeNull()
  cleanup()
  saveClaudeKey('sk-ant-a')
  set('wanderlist_token', 'ntn_own')
  render(<Glance />)
  fireEvent.click(screen.getByRole('radio', { name: /^In Notion/ }))
  expect(screen.getByText('data in Notion')).toBeTruthy()
  expect(screen.queryByText('not in use here')).toBeNull()
  expect(screen.queryByText('full copy in Notion')).toBeNull()
})

it('lists what is shared, and what the backup holds', () => {
  render(<><Shared /><Scope /></>)
  expect(screen.getByText('Findings database').nextSibling.textContent).toBe('Marquee, Radar-B and Wanderlist')
  expect(screen.getByText('Claude key').nextSibling.textContent).toMatch(/^Daily Stoic, Fit Check, KeyPath/)
  expect(screen.getByText(/In the backup/).parentElement.textContent).toMatch(/The Long Listen \(all three rooms\)/)
})

it('names every Long Listen room in its backup line', () => {
  for (const room of PARTS.filter((p) => p.id.startsWith('long-listen'))) expect(row('long-listen').backup.text).toContain(room.what)
})

it('says which apps have one look from the registry, so a new one is named', () => {
  expect(ONE_LOOK.length).toBeGreaterThan(0)
  for (const title of ONE_LOOK) {
    expect(APPS.find((a) => a.title === title).joins.theme).toBe(false)
    expect(THEMED.map((t) => t.title)).not.toContain(title)
  }
})
