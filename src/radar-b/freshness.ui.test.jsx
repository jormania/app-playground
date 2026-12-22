// @vitest-environment happy-dom
// Live mode against a fake /api/notion relay: what the reader is told when the
// device goes offline, comes back, or a refresh fails — and that the cache's
// read time only moves when something was actually read.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import App from './App.jsx'
import { __resetBackToClose } from '../shared/useBackToClose'

const relay = { down: false, calls: 0 }
const radarRow = {
  id: 'r1',
  properties: {
    Name: { title: [{ plain_text: 'Concert de test' }] },
    When: { date: { start: '2099-01-01' } }, // far ahead: lands in "Mai târziu"
    Confidence: { select: { name: 'reported' } },
  },
}

function fakeFetch(_url, init) {
  relay.calls++
  if (relay.down) return Promise.reject(new TypeError('Failed to fetch'))
  const { path } = JSON.parse(init.body)
  const body = path.startsWith('databases/') && path.includes('fbe904166c9e40fcbf723417e15a17bf')
    ? { results: [radarRow], has_more: false }
    : { results: [], has_more: false }
  return Promise.resolve({ ok: true, status: 200, json: async () => body, headers: { get: () => null } })
}

const cache = () => JSON.parse(localStorage.getItem('radarb_cache'))
const settle = () => act(() => new Promise((r) => setTimeout(r, 30)))

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('radarb_token', JSON.stringify('secret_test'))
  relay.down = false
  relay.calls = 0
  __resetBackToClose()
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function openLive() {
  render(<App />)
  await settle()
  expect(cache().fetchedAt.events).toBeTypeOf('number')
}

describe('offline and failed refreshes, in live mode', () => {
  test('live and fresh: no status line at all', async () => {
    await openLive()
    expect(document.querySelector('[role="status"].ct-notice')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('going offline says so and keeps the copy; coming back refreshes on its own', async () => {
    await openLive()
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    expect(document.querySelector('[role="status"].ct-notice').textContent).toMatch(/Ești offline — arăt copia citită din Notion chiar acum/)
    const before = relay.calls
    await act(async () => { window.dispatchEvent(new Event('online')) })
    await settle()
    expect(relay.calls).toBeGreaterThan(before)
    expect(document.querySelector('[role="status"].ct-notice')).toBeNull()
  })

  test('a failed refresh keeps the cache, does not bump its read time, and says how old the screen is', async () => {
    await openLive()
    const readAt = cache().fetchedAt.events
    const writtenAt = cache().cachedAt
    relay.down = true
    vi.spyOn(Date, 'now').mockReturnValue(readAt + 3 * 60_000)
    await act(async () => { window.dispatchEvent(new Event('online')) }) // any trigger of load()
    await settle()
    expect(cache().fetchedAt.events).toBe(readAt)
    expect(cache().cachedAt).toBe(writtenAt)
    expect(cache().events.length).toBeGreaterThan(0)
    expect(screen.getByRole('alert').textContent).toMatch(/Actualizarea n-a reușit/)
  })

  test('opening with an old cache shows its age while the refresh runs', async () => {
    const old = Date.now() - 2 * 86_400_000
    localStorage.setItem('radarb_cache', JSON.stringify({ events: [], saved: [], suggested: null, fetchedAt: { events: old, saved: old, suggested: old } }))
    let release
    vi.stubGlobal('fetch', vi.fn((u, i) => new Promise((r) => { release = () => r(fakeFetch(u, i)) })))
    render(<App />)
    await act(async () => {})
    expect(document.querySelector('[role="status"].ct-notice').textContent).toMatch(/Copia de pe dispozitiv, citită din Notion acum 2 zile/)
    release()
  })
})
