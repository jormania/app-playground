// @vitest-environment happy-dom
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// The demo client, with a switch that makes its reads fail the way a dropped
// connection or a Notion outage would.
const failing = { events: false, saved: false }
vi.mock('./fixtures.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    createFixtureClient: () => {
      const c = mod.createFixtureClient()
      return {
        ...c,
        listEvents: () => (failing.events ? Promise.reject(new TypeError('Failed to fetch')) : c.listEvents()),
        listSaved: () => (failing.saved ? Promise.reject(new TypeError('Failed to fetch')) : c.listSaved()),
      }
    },
  }
})

const { default: App } = await import('./App.jsx')
const { __resetBackToClose } = await import('../shared/useBackToClose')

beforeEach(() => {
  localStorage.clear()
  failing.events = false
  failing.saved = false
  __resetBackToClose()
  window.history.replaceState(null, '')
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function open() {
  render(<App />)
  await screen.findByRole('tab', { name: /Ce urmează/ })
  return screen.findByRole('heading', { name: /Trio Nocturn/ })
}

/** The tab coming back after more than the one-minute refresh throttle. */
async function refreshOnReturn() {
  const later = Date.now() + 120_000
  vi.spyOn(Date, 'now').mockReturnValue(later)
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
    await new Promise((r) => setTimeout(r, 20))
  })
}

describe('Radar-B when a refresh fails', () => {
  test('keeps the events it already had and says the refresh failed', async () => {
    await open()
    failing.events = true
    failing.saved = true
    await refreshOnReturn()
    expect(await screen.findByText(/Actualizarea n-a reușit/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Trio Nocturn/ })).toBeTruthy()
  })

  test('a failed Wanderlist read keeps the "in Wanderlist" mark, so it is not offered for saving again', async () => {
    await open()
    failing.saved = true
    await refreshOnReturn()
    const card = screen.getByRole('heading', { name: /Trio Nocturn/ }).closest('.ct-card')
    expect(card.textContent).toMatch(/în Wanderlist/)
  })
})

describe('Radar-B manual refresh', () => {
  test('the refresh button next to the wordmark reloads on a tap', async () => {
    await open()
    failing.events = true
    await userEvent.click(screen.getByRole('button', { name: 'Reîmprospătează' }))
    expect(await screen.findByText(/Actualizarea n-a reușit/)).toBeTruthy()
  })
})

describe('Radar-B back gesture and Escape', () => {
  test('Back closes the detail instead of leaving the app', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('Back from the save draft returns to the detail, then to the list', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    await userEvent.click(screen.getByRole('button', { name: 'Păstrează în Wanderlist' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(2)
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 20)) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('Escape closes the detail', async () => {
    await open()
    await userEvent.click(screen.getByRole('heading', { name: /Lumin/ }).querySelector('button'))
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
