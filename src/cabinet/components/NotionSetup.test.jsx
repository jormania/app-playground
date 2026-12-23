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
