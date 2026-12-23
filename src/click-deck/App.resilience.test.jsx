/**
 * @vitest-environment jsdom
 */
// Resilience and messaging behaviour added in the 2026-12 audit
// (CLICK_DECK_AUDIT.md): per-game rollback, load sequencing, toast timing,
// contextual empty states and the stale-data sync banner. Kept apart from
// App.test.jsx so its fixtures can be shaped for concurrency without
// disturbing the existing ones.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { App } from './App'

const { games } = vi.hoisted(() => ({
  games: [
    { id: 'a', title: 'Alpha Quest', year: 1990, developer: 'Studio A', status: 'Completed', rating: 2, tags: ['Comedy'], journal: '' },
    { id: 'b', title: 'Beta Noir', year: 1995, developer: 'Studio B', status: 'Backlog', rating: null, tags: ['Noir'], journal: '' }
  ]
}))

vi.mock('./lib/mcp-connector', () => ({
  McpConnector: {
    isInitialized: () => true,
    getGames: vi.fn(),
    addGame: vi.fn(),
    updateGame: vi.fn().mockResolvedValue(undefined),
    updateGameCover: vi.fn().mockResolvedValue(undefined),
    updateGameStatus: vi.fn().mockResolvedValue(undefined),
    deleteGame: vi.fn().mockResolvedValue(undefined)
  }
}))

window.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

async function mcp() {
  return (await import('./lib/mcp-connector')).McpConnector
}

// The one part of Settings that reloads the collection.
function reconnectFromSettings() {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ object: 'database' }) })))
  fireEvent.click(screen.getByLabelText('Settings'))
  fireEvent.change(screen.getByLabelText('Notion token'), { target: { value: 'secret_abc' } })
  fireEvent.change(screen.getByLabelText('Games database'), { target: { value: '0123456789abcdef0123456789abcdef' } })
  fireEvent.click(screen.getByText('Test and connect'))
}

describe('App resilience', () => {
  beforeEach(async () => {
    localStorage.clear()
    const M = await mcp()
    M.getGames.mockReset().mockResolvedValue(games.map(g => ({ ...g })))
    M.updateGameStatus.mockReset().mockResolvedValue(undefined)
    M.updateGame.mockReset().mockResolvedValue(undefined)
    M.updateGameCover.mockReset().mockResolvedValue(undefined)
    M.deleteGame.mockReset().mockResolvedValue(undefined)
    M.addGame.mockReset()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('a failed write to one game does not roll back a successful change to another', async () => {
    const M = await mcp()
    const ratingWrite = deferred()
    M.updateGameStatus
      .mockImplementationOnce(() => ratingWrite.promise) // rate Alpha (will fail)
      .mockResolvedValueOnce(undefined) // Beta -> Playing (succeeds)
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Rate 5 stars'))
    const betaCard = screen.getByText('Beta Noir').closest('.cd-game-card')
    fireEvent.click(Array.from(betaCard.querySelectorAll('.cd-quick-btn')).find(b => b.textContent === 'Playing'))
    await waitFor(() => expect(M.updateGameStatus).toHaveBeenCalledTimes(2))

    await act(async () => { ratingWrite.reject(Object.assign(new Error('rate limited'), { status: 429, code: 'rate_limited' })) })

    await waitFor(() => expect(screen.getByText(/UPDATE FAILED: Alpha Quest/)).toBeTruthy())
    // Beta's successful change survives; the old snapshot rollback reverted it.
    const betaAfter = screen.getByText('Beta Noir').closest('.cd-game-card')
    expect(betaAfter.querySelector('.cd-quick-btn.active').textContent).toBe('Playing')
    // Alpha's rating is back to what Notion still holds (2 stars).
    const alphaCard = screen.getByText('Alpha Quest').closest('.cd-game-card')
    expect(alphaCard.querySelectorAll('.cd-rating-star[aria-pressed="true"]')[0].getAttribute('aria-label')).toBe('Rate 2 stars')
    // And the reason is translated, not raw.
    expect(screen.getByText(/rate-limiting/)).toBeTruthy()
  })

  it('does not roll back a game when a newer write to it has already started', async () => {
    const M = await mcp()
    const first = deferred()
    M.updateGameStatus
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValueOnce(undefined)
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Rate 4 stars'))
    fireEvent.click(screen.getByLabelText('Rate 5 stars'))
    await waitFor(() => expect(M.updateGameStatus).toHaveBeenCalledTimes(2))
    await act(async () => { first.reject(new Error('boom')) })

    await waitFor(() => expect(screen.getByText(/UPDATE FAILED/)).toBeTruthy())
    const alphaCard = screen.getByText('Alpha Quest').closest('.cd-game-card')
    expect(alphaCard.querySelector('.cd-rating-star[aria-pressed="true"]').getAttribute('aria-label')).toBe('Rate 5 stars')
  })

  it('ignores an older load that resolves after a newer one', async () => {
    const M = await mcp()
    const slow = deferred()
    M.getGames
      .mockRejectedValueOnce(new Error('first load failed')) // initial mount
      .mockImplementationOnce(() => slow.promise) // [RETRY] #1 (slow, stale)
      .mockResolvedValueOnce([{ ...games[0], title: 'Fresh Title' }]) // [RETRY] #2
    render(<App />)
    await waitFor(() => expect(screen.getByText(/SYNC FAILED/)).toBeTruthy())

    fireEvent.click(screen.getByText('[RETRY]'))
    await waitFor(() => expect(M.getGames).toHaveBeenCalledTimes(2))
    // A second load while the first retry is still out — Settings' Notion connection.
    reconnectFromSettings()
    await waitFor(() => expect(screen.getByText('Fresh Title')).toBeTruthy())

    await act(async () => { slow.resolve([{ ...games[0], title: 'Stale Title' }]) })
    expect(screen.queryByText('Stale Title')).toBeNull()
    expect(screen.getByText('Fresh Title')).toBeTruthy()
  })

  it('says the collection may be stale when a refresh fails over already-loaded data', async () => {
    const M = await mcp()
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    M.getGames.mockRejectedValueOnce(Object.assign(new Error('Unauthorized'), { status: 401, code: 'unauthorized' }))
    // Trigger a reload by reconnecting in Settings.
    reconnectFromSettings()
    await waitFor(() => expect(screen.getByText(/SYNC FAILED: Notion rejected the token/)).toBeTruthy())
    expect(screen.getByText(/may be out of date/)).toBeTruthy()
    expect(screen.getByText('[SETTINGS]')).toBeTruthy()
    // The already-loaded collection stays usable underneath.
    expect(screen.getByText('Alpha Quest')).toBeTruthy()
  })

  describe('toasts', () => {
    it('an earlier toast\'s timer no longer clears a newer toast early', async () => {
      const M = await mcp()
      M.updateGameStatus
        .mockRejectedValueOnce(new Error('first'))
        .mockRejectedValueOnce(new Error('second'))
      render(<App />)
      await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
      vi.useFakeTimers({ shouldAdvanceTime: true })

      fireEvent.click(screen.getByLabelText('Rate 4 stars'))
      await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
      fireEvent.click(screen.getByLabelText('Rate 3 stars'))
      await act(async () => { await vi.advanceTimersByTimeAsync(50) })
      expect(screen.getAllByText(/UPDATE FAILED/).length).toBe(2)

      // The first error toast (8s) expires; the second must still be up.
      await act(async () => { await vi.advanceTimersByTimeAsync(3500) })
      expect(screen.getAllByText(/UPDATE FAILED/).length).toBe(1)
      expect(screen.getByText(/second|UPDATE FAILED/)).toBeTruthy()
    })

    it('can be dismissed by clicking it', async () => {
      const M = await mcp()
      M.updateGameStatus.mockRejectedValueOnce(new Error('nope'))
      render(<App />)
      await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
      fireEvent.click(screen.getByLabelText('Rate 4 stars'))
      const toast = await screen.findByText(/UPDATE FAILED/)
      fireEvent.click(toast)
      expect(screen.queryByText(/UPDATE FAILED/)).toBeNull()
    })
  })

  describe('Timeline empty states', () => {
    it('says which filter emptied the view and offers to clear it', async () => {
      render(<App />)
      await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
      fireEvent.change(screen.getByPlaceholderText('SEARCH...'), { target: { value: 'zzz' } })
      await waitFor(() => expect(screen.getByText(/0 OF 2 RECORDS MATCH/)).toBeTruthy())
      expect(screen.getByText(/SEARCH "zzz"/)).toBeTruthy()
      fireEvent.click(screen.getByText('[CLEAR FILTERS]'))
      await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    })

    it('tells a genuinely empty collection apart from a filtered-out one', async () => {
      const M = await mcp()
      M.getGames.mockResolvedValueOnce([])
      render(<App />)
      await waitFor(() => expect(screen.getByText(/COLLECTION EMPTY/)).toBeTruthy())
      expect(screen.queryByText(/RECORDS MATCH/)).toBeNull()
    })
  })

  it('shows whether the app is on the local demo or a live Notion database', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    expect(screen.getByText('[DEMO · LOCAL]')).toBeTruthy()
    cleanup()
    localStorage.setItem('cd_notion_token', 'secret_x')
    localStorage.setItem('cd_notion_db', 'abc')
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    expect(screen.getByText('[NOTION]')).toBeTruthy()
  })

  it('keeps properties that saved when only the separate cover write fails', async () => {
    const M = await mcp()
    M.updateGameCover.mockRejectedValueOnce(new Error('cover failed'))
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    fireEvent.click(screen.getAllByText('[E]DIT')[0])
    fireEvent.change(screen.getByDisplayValue('Studio A'), { target: { value: 'Studio Renamed' } })
    fireEvent.change(screen.getByPlaceholderText('https://...'), { target: { value: 'https://example.com/new.jpg' } })
    fireEvent.click(screen.getByText('SAVE_DATA'))
    await waitFor(() => expect(screen.getByText(/saved, but the cover image did not update/)).toBeTruthy())
    expect(screen.getByText('Studio Renamed')).toBeTruthy()
  })

  it('saves an edit against the record the editor opened with, writing only the changed field locally', async () => {
    const M = await mcp()
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    fireEvent.click(screen.getAllByText('[E]DIT')[0])
    fireEvent.change(screen.getByDisplayValue('Studio A'), { target: { value: 'Studio Renamed' } })
    fireEvent.click(screen.getByText('SAVE_DATA'))
    await waitFor(() => expect(M.updateGame).toHaveBeenCalled())
    const [id, next, baseline] = M.updateGame.mock.calls.at(-1)
    expect(baseline).toBeTruthy()
    expect(baseline.id).toBe(id)
    expect(baseline.developer).toBe('Studio A')
    expect(next.developer).toBe('Studio Renamed')
  })

  it('does not open a second Editor from the n shortcut while a modal is open', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByText('Alpha Quest')).toBeTruthy())
    fireEvent.click(screen.getByLabelText('Settings'))
    fireEvent.keyDown(screen.getByText('SYSTEM_SETTINGS'), { key: 'n' })
    expect(screen.queryByText('NEW_ENTRY')).toBeNull()
  })
})
