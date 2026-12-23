// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NotionSetup } from './NotionSetup'

const SUGGESTED = 'e'.repeat(32)
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('jod_token', 'ntn_old')
  localStorage.setItem('radarb_token', '"ntn_radar"')
  localStorage.setItem('radarb_suggested_page', JSON.stringify(SUGGESTED))
  vi.stubGlobal('fetch', vi.fn(async (_url, { body }) => {
    const { path } = JSON.parse(body)
    if (path === `pages/${SUGGESTED}`) return new Response('{"message":"no"}', { status: 404 })
    const json = path === 'search' || path.includes('/children') ? { results: [] } : { id: 'x' }
    return new Response(JSON.stringify(json), { status: 200 })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

it('says which server job needs a new token, and stays quiet when the server can’t be asked', async () => {
  localStorage.setItem('notion:token', '"ntn_all"')
  const jobs = [{ id: 'wanderlist', state: 'ok', same: true }, { id: 'click-deck', state: 'ok', same: false }, { id: 'marquee', state: 'refused', same: false }]
  const fetch = vi.fn(async () => new Response(JSON.stringify({ jobs })))
  vi.stubGlobal('fetch', fetch)
  render(<NotionSetup />)
  await screen.findByText('Wanderlist’s reminder emails: working.')
  expect(screen.getByText(/Click Deck’s nightly prices: working, with another token.*Replace CLICKDECK_NOTION_TOKEN/)).toBeTruthy()
  expect(screen.getByText(/no longer accepts its token\. Replace MARQUEE_NOTION_TOKEN/).dataset.tone).toBe('bad')
  cleanup()
  fetch.mockImplementation(async () => new Response('<html>', { status: 404 }))
  render(<NotionSetup />)
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('group', { name: 'On the server' })).toBeNull()
})

it('checks first, says what each app gets, and changes only what is ticked', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 400 })
  render(<NotionSetup />)
  fireEvent.change(screen.getByLabelText('Notion token'), { target: { value: ' ntn_all ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Check it' }))
  const journal = await screen.findByRole('checkbox', { name: /Journal of Delights.*Has its own token now/ }, { timeout: 5000 })
  expect(localStorage.getItem('jod_token')).toBe('ntn_old')
  expect(journal.checked).toBe(true)
  expect(screen.getByRole('checkbox', { name: /Sol Odyssey.*Needs its links/ }).disabled).toBe(true)
  // What to do is said in Notion's own words, since nothing on this page can fix it.
  expect(screen.getByRole('checkbox', { name: /Radar-B.*can’t open Suggested events page\. In Notion, open it, tap •••, then Connections/ }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: /Wanderlist/ }))
  fireEvent.click(screen.getByRole('button', { name: /^Connect \d+ apps$/ }))
  await screen.findByText(/^Connected \d+ apps/, {}, { timeout: 5000 })
  expect(localStorage.getItem('jod_token')).toBe('ntn_all')
  expect(localStorage.getItem('wanderlist_token')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
  expect(localStorage.getItem('jod_token')).toBe('ntn_all')
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
  await screen.findByText(/Removed from this device/)
  expect(localStorage.getItem('jod_token')).toBe('')
})

it('says when a link saved here is an older one, rather than asking for the database to be shared', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 400 })
  localStorage.setItem('loom_database', SUGGESTED)
  vi.stubGlobal('fetch', vi.fn(async (_url, { body }) => {
    const { path } = JSON.parse(body)
    if (path.endsWith(SUGGESTED)) return new Response('{"message":"no"}', { status: 404 })
    const page = { id: 'a'.repeat(32), properties: { title: { type: 'title', title: [{ plain_text: 'Cabinet setup' }] } } }
    const code = { id: 'c', type: 'code', code: { rich_text: [{ plain_text: JSON.stringify({ apps: { loom: { threads: 'b'.repeat(32) } } }) }] } }
    return new Response(JSON.stringify(path === 'search' ? { results: [page] } : path.includes('/children') ? { results: [code] } : { id: 'x' }))
  }))
  render(<NotionSetup />)
  fireEvent.change(screen.getByLabelText('Notion token'), { target: { value: 'ntn_all' } })
  fireEvent.click(screen.getByRole('button', { name: 'Check it' }))
  const loom = await screen.findByRole('checkbox', { name: /Loom.*an older link saved for Threads.*Tick it to use that one here/ }, { timeout: 5000 })
  expect([loom.checked, loom.disabled]).toEqual([false, false])
})
