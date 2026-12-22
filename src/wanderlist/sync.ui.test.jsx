// @vitest-environment happy-dom
// The sync banner as you meet it in live mode, against a fake /api/notion relay: a
// waiting change, one Notion refuses, a dropped connection, and a sync that lands.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'
import { DEFAULT_DATABASE_ID } from './notionClient.js'
import { __resetBackToClose } from '../shared/useBackToClose'

const OUTBOX = `wanderlist_outbox:${DEFAULT_DATABASE_ID}`
const page = (id, name) => ({ id, properties: { Name: { title: [{ plain_text: name, text: { content: name } }] } } })

// relay.mode: 'ok' | 'down' (fetch rejects) | 'refuse' (PATCH → 404)
const relay = { mode: 'ok', patches: 0 }
function fakeFetch(url, init) {
  if (relay.mode === 'down') return Promise.reject(new TypeError('Failed to fetch'))
  const { path, method } = JSON.parse(init.body)
  const reply = (status, body) => Promise.resolve({ ok: status < 400, status, json: async () => body, headers: { get: () => null } })
  if (method === 'PATCH') {
    relay.patches++
    if (relay.mode === 'refuse') return reply(404, { message: 'Could not find page with ID: a.' })
    return reply(200, page(path.split('/')[1], 'Expo'))
  }
  return reply(200, { results: [page('a', 'Expo')], has_more: false })
}

const queueEdit = () => localStorage.setItem(OUTBOX, JSON.stringify([
  { tempId: 'pending-1', kind: 'update', id: 'a', entry: { id: 'a', name: 'Expo', going: true }, fields: ['going'], queuedAt: 1 },
]))

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('wanderlist_token', 'secret_test')
  relay.mode = 'ok'
  relay.patches = 0
  __resetBackToClose()
  window.history.replaceState(null, '')
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('sync banner', () => {
  test('a waiting change syncs on load and says so', async () => {
    queueEdit()
    render(<App />)
    expect(await screen.findByText(/Synced 1 change to Notion/)).toBeTruthy()
    expect(relay.patches).toBe(1)
    expect(JSON.parse(localStorage.getItem(OUTBOX))).toEqual([])
  })

  test('a change Notion refuses is kept, explained, retryable and discardable', async () => {
    queueEdit()
    relay.mode = 'refuse'
    render(<App />)
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toMatch(/1 change didn’t get into Notion/)
    expect(banner.textContent).toMatch(/isn’t shared|deleted in Notion/)
    expect(JSON.parse(localStorage.getItem(OUTBOX))).toHaveLength(1) // never dropped

    // Retry once the cause is fixed.
    relay.mode = 'ok'
    await userEvent.click(within(banner).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem(OUTBOX))).toEqual([]))
    await waitFor(() => expect(screen.queryByText(/didn’t get into Notion/)).toBeNull())
  })

  test('Discard asks first, then drops only that change', async () => {
    queueEdit()
    relay.mode = 'refuse'
    render(<App />)
    const banner = await screen.findByRole('alert')
    await userEvent.click(within(banner).getByRole('button', { name: 'Discard' }))
    expect(within(banner).getByRole('alertdialog').textContent).toMatch(/only on this device/)
    await userEvent.click(within(banner).getByRole('button', { name: 'Cancel' }))
    expect(JSON.parse(localStorage.getItem(OUTBOX))).toHaveLength(1)
    await userEvent.click(within(banner).getByRole('button', { name: 'Discard' }))
    await userEvent.click(within(banner).getByRole('button', { name: 'Discard' }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem(OUTBOX))).toEqual([]))
  })

  test('offline: the count of changes saved on this device is visible', async () => {
    queueEdit()
    relay.mode = 'down'
    render(<App />)
    expect(await screen.findByText(/1 change is saved here/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(OUTBOX))).toHaveLength(1)
  })
})
