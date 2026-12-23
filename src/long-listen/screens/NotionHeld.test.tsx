// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from '../App'
import { Repo, memoryStore } from '../store/repo'
import { demoCurator } from '../dev/demoCurator'

const PAGE = 'a'.repeat(32)
let writes: string[] = []
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  writes = []
  localStorage.setItem('long-listen:settings', JSON.stringify({ notionToken: 'ntn_all', notionPage: PAGE }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string }) => {
    if (!String(url).includes('/api/notion')) return new Response('{}', { status: 404 })
    const { path, method } = JSON.parse(init?.body ?? '{}')
    if (path.includes(`${PAGE}/children`)) return Response.json({ results: [{ id: 'J', type: 'child_database', child_database: { title: 'Journal' } }] })
    if (path === 'databases/J/query') return Response.json({ results: [{ id: 'row' }] })
    if (method !== 'GET') writes.push(path)
    return Response.json({ id: 'x', results: [] })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('a new device leaves a used notebook alone until the listener says to write over it', async () => {
  window.location.hash = '#/settings'
  render(<App repo={new Repo(memoryStore())} curator={demoCurator()} />)
  await screen.findByText(/already holds a journey that isn’t on this device\. Nothing was written/)
  expect(screen.getByText('Waiting for you')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Write to it anyway…' }))
  expect(writes).toEqual([])
  fireEvent.click(await screen.findByRole('button', { name: 'Write over it' }))
  await waitFor(() => expect(writes.length).toBeGreaterThan(0))
  await waitFor(() => expect(screen.queryByText('Waiting for you')).toBeNull())
})

it('says so outside Settings too', async () => {
  window.location.hash = '#/'
  render(<App repo={new Repo(memoryStore())} curator={demoCurator()} />)
  // Calls to Notion are paced, and the test before spent the first burst.
  await screen.findByText(/Nothing was written to it\. See Notion in Settings/, {}, { timeout: 8000 })
}, 10_000)
