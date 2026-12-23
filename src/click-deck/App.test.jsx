/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { App } from './App'

// vi.mock factories are hoisted above imports/top-level consts, so the fixture
// data has to live inside vi.hoisted rather than a plain top-level const.
const { games } = vi.hoisted(() => ({
  games: [
    {
      id: '1', title: 'Monkey Island', year: 1990, developer: 'LucasArts',
      status: 'Completed', tags: ['Comedy'], journal: '', isDiscounted: false
    },
    {
      id: '2', title: 'The Last Express', year: 1997, developer: 'Smoking Car',
      status: 'Backlog', tags: ['Mystery'], journal: '', isDiscounted: true, discountPercent: 0.8, price: 1.39
    }
  ]
}))

vi.mock('./lib/mcp-connector', () => ({
  McpConnector: {
    isInitialized: () => true,
    getGames: vi.fn().mockResolvedValue(games),
    addGame: vi.fn(),
    updateGame: vi.fn(),
    updateGameStatus: vi.fn().mockResolvedValue(undefined),
    deleteGame: vi.fn().mockResolvedValue(undefined)
  }
}))

window.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// The app opens on Now; the cards are in the Collection.
const renderCollection = () => { render(<App />); fireEvent.click(screen.getByLabelText('Collection view')) }

describe('App', () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    document.body.innerHTML = ''
    // App reads/writes discount-snooze and price-tracking state via localStorage;
    // clear it so tests don't leak state into each other.
    localStorage.clear()
  })

  it('renders games correctly', async () => {
    renderCollection()

    await waitFor(() => {
      expect(screen.getByText('Monkey Island')).toBeTruthy()
    })
  })

  it('filters the timeline by search query', async () => {
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    fireEvent.change(screen.getByPlaceholderText('SEARCH...'), { target: { value: 'Last Express' } })

    await waitFor(() => {
      expect(screen.getByText('The Last Express')).toBeTruthy()
      expect(screen.queryByText('Monkey Island')).toBeNull()
    })
  })

  it('filters the timeline by status chip', async () => {
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    fireEvent.click(screen.getByText('[BACKLOG]'))

    await waitFor(() => {
      expect(screen.getByText('The Last Express')).toBeTruthy()
      expect(screen.queryByText('Monkey Island')).toBeNull()
    })
  })

  it('keeps a card in place when its quick-status moves it out of the status filter, so a repeat tap cannot hit the next card', async () => {
    const { McpConnector } = await import('./lib/mcp-connector')
    McpConnector.updateGameStatus.mockClear()
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    fireEvent.click(screen.getByText('[BACKLOG]'))
    await waitFor(() => expect(screen.queryByText('Monkey Island')).toBeNull())

    const card = screen.getByText('The Last Express').closest('.cd-game-card') || screen.getByText('The Last Express').parentElement.parentElement
    fireEvent.click(within(card).getByRole('button', { name: 'Completed' }))

    await waitFor(() => expect(McpConnector.updateGameStatus).toHaveBeenCalledTimes(1))
    // Still on screen under [BACKLOG], now showing its new status.
    expect(screen.getByText('The Last Express')).toBeTruthy()

    // Leaving and re-entering the view drops the pin.
    fireEvent.click(screen.getByText('[ALL]'))
    fireEvent.click(screen.getByText('[BACKLOG]'))
    await waitFor(() => expect(screen.queryByText('The Last Express')).toBeNull())
  })

  it('shows the discount banner and opens the discount modal for on-sale games', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByText('PLAYING NOW')).toBeTruthy())

    expect(screen.getByText(/GAME ON SALE/)).toBeTruthy()
    fireEvent.click(screen.getByText(/GAME ON SALE/))

    await waitFor(() => {
      expect(screen.getByText('ACTIVE_DISCOUNT')).toBeTruthy()
    })
  })

  it('hides the discount banner for 24h after it is dismissed', async () => {
    render(<App />)
    await waitFor(() => expect(screen.getByText(/GAME ON SALE/)).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Dismiss for 24 hours'))
    expect(screen.queryByText(/GAME ON SALE/)).toBeNull()

    cleanup()
    render(<App />)
    await waitFor(() => expect(screen.getByText('PLAYING NOW')).toBeTruthy())
    expect(screen.queryByText(/GAME ON SALE/)).toBeNull()
  })

  it('orders the discount modal by discount percent, biggest deal first — not price, not collection order', async () => {
    const { McpConnector } = await import('./lib/mcp-connector')
    const discountGames = [
      { id: 'd1', title: 'Small Discount Big Price', year: 2020, developer: 'X', status: 'Backlog', tags: [], journal: '', isDiscounted: true, discountPercent: 0.25, price: 14.99 },
      { id: 'd2', title: 'Huge Discount Small Price', year: 2021, developer: 'Y', status: 'Backlog', tags: [], journal: '', isDiscounted: true, discountPercent: 0.8, price: 1.99 },
      { id: 'd3', title: 'Middling Discount', year: 2022, developer: 'Z', status: 'Backlog', tags: [], journal: '', isDiscounted: true, discountPercent: 0.5, price: 5.99 }
    ]
    McpConnector.getGames.mockResolvedValueOnce(discountGames)

    render(<App />)
    await waitFor(() => expect(screen.getByText(/GAMES ON SALE/)).toBeTruthy())
    fireEvent.click(screen.getByText(/GAMES ON SALE/))

    await waitFor(() => expect(screen.getByText('ACTIVE_DISCOUNT')).toBeTruthy())
    const titles = Array.from(document.querySelectorAll('.cd-discount-info h4')).map(h => h.textContent)
    expect(titles).toEqual(['Huge Discount Small Price', 'Middling Discount', 'Small Discount Big Price'])
  })

  it('toasts a price drop detected against the previously seen price', async () => {
    localStorage.setItem('cd_last_prices', JSON.stringify({ '2': 99.99 }))
    renderCollection()

    await waitFor(() => {
      expect(screen.getByText(/PRICE DROP/)).toBeTruthy()
    })
  })

  it('broadens search to match tags and journal text, not just title/developer', async () => {
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    fireEvent.change(screen.getByPlaceholderText('SEARCH...'), { target: { value: 'mystery' } })
    await waitFor(() => {
      expect(screen.getByText('The Last Express')).toBeTruthy()
      expect(screen.queryByText('Monkey Island')).toBeNull()
    })
  })

  it('shows a distinct sync-error banner (not an empty state) when getGames fails', async () => {
    const { McpConnector } = await import('./lib/mcp-connector')
    McpConnector.getGames.mockRejectedValueOnce(new Error('Invalid token'))

    renderCollection()

    await waitFor(() => {
      expect(screen.getByText(/SYNC FAILED: Invalid token/)).toBeTruthy()
    })
    expect(screen.queryByText(/RECORDS FOUND/)).toBeNull()
  })

  it('updates status optimistically without a full games re-fetch', async () => {
    const { McpConnector } = await import('./lib/mcp-connector')
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    const callsBefore = McpConnector.getGames.mock.calls.length
    fireEvent.click(screen.getByLabelText('Rate 3 stars'))

    await waitFor(() => {
      // 4th arg (completedAt) is undefined — this fixture predates the R2
      // schema patch (no `completedAt` key at all), so handleUpdateStatus
      // must leave it untouched rather than writing anything.
      expect(McpConnector.updateGameStatus).toHaveBeenCalledWith('1', 'Completed', 3, undefined)
    })
    // No additional getGames() call — the UI updates from local state, not a re-fetch.
    expect(McpConnector.getGames.mock.calls.length).toBe(callsBefore)
  })

  describe('Completed At auto-stamping (R2)', () => {
    const schemaGames = [
      {
        id: '1', title: 'Monkey Island', year: 1990, developer: 'LucasArts',
        status: 'Backlog', tags: ['Comedy'], journal: '', isDiscounted: false, rating: null, completedAt: null
      },
      {
        id: '2', title: 'The Last Express', year: 1997, developer: 'Smoking Car',
        status: 'Completed', tags: ['Mystery'], journal: '', isDiscounted: false, rating: null, completedAt: '2026-01-01'
      }
    ]

    it('stamps completedAt = today on an observed non-Completed -> Completed transition', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(schemaGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      // Monkey Island starts Backlog — cycle it to Completed via its own
      // quick-update row (scoped so it doesn't hit Last Express's).
      const card = screen.getByText('Monkey Island').closest('.cd-game-card')
      fireEvent.click(within(card).getByText('Completed'))

      const now = new Date()
      const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
      await waitFor(() => {
        expect(McpConnector.updateGameStatus).toHaveBeenCalledWith('1', 'Completed', null, today)
      })
    })

    it('clears completedAt on an observed Completed -> non-Completed transition', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(schemaGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('The Last Express')).toBeTruthy())

      // Cycle the already-Completed card's status back to Backlog via its
      // own quick-update row (scoped so it doesn't hit Monkey Island's).
      const card = screen.getByText('The Last Express').closest('.cd-game-card')
      fireEvent.click(within(card).getByText('Backlog'))

      await waitFor(() => {
        expect(McpConnector.updateGameStatus).toHaveBeenCalledWith('2', 'Backlog', null, null)
      })
    })

    it('clears a stale rating on an observed Completed -> non-Completed transition, not just completedAt', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      const ratedGames = [
        {
          id: '3', title: 'Pentiment', year: 2022, developer: 'Obsidian Entertainment',
          status: 'Completed', tags: ['Narrative'], journal: '', isDiscounted: false, rating: 5, completedAt: '2026-01-01'
        }
      ]
      McpConnector.getGames.mockResolvedValueOnce(ratedGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Pentiment')).toBeTruthy())

      const card = screen.getByText('Pentiment').closest('.cd-game-card')
      fireEvent.click(within(card).getByText('Backlog'))

      await waitFor(() => {
        // 3rd arg (rating) must be null even though the game was rated 5 —
        // leaving Completed clears a rating the same way it clears
        // completedAt, so it never lingers and skews Highest Rated sort on
        // a game that isn't marked finished anymore.
        expect(McpConnector.updateGameStatus).toHaveBeenCalledWith('3', 'Backlog', null, null)
      })
    })

    it('does not clear rating when the star buttons change rating without changing status', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(schemaGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('The Last Express')).toBeTruthy())

      const card = screen.getByText('The Last Express').closest('.cd-game-card')
      fireEvent.click(within(card).getByLabelText('Rate 4 stars'))

      await waitFor(() => {
        expect(McpConnector.updateGameStatus).toHaveBeenCalledWith('2', 'Completed', 4, undefined)
      })
    })
  })

  it('rolls back an optimistic status update and toasts on failure', async () => {
    const { McpConnector } = await import('./lib/mcp-connector')
    McpConnector.updateGameStatus.mockRejectedValueOnce(new Error('network down'))
    renderCollection()
    await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

    fireEvent.click(screen.getByLabelText('Rate 3 stars'))

    await waitFor(() => {
      expect(screen.getByText(/UPDATE FAILED/)).toBeTruthy()
    })
  })

  describe('discount banner persistence', () => {
    it('hides the dismiss button and ignores the snooze when persistent mode is on', async () => {
      localStorage.setItem('cd_discount_banner_persistent', 'true')
      localStorage.setItem('cd_discount_snooze_until', String(Date.now() + 1000 * 60 * 60))
      render(<App />)

      await waitFor(() => expect(screen.getByText(/GAME ON SALE/)).toBeTruthy())
      expect(screen.queryByLabelText('Dismiss for 24 hours')).toBeNull()
    })
  })

  describe('sort/status filter persistence', () => {
    it('restores a previously-saved sort mode and status filter on load instead of resetting to defaults', async () => {
      localStorage.setItem('cd_sort_by', 'alpha')
      localStorage.setItem('cd_status_filter', 'Backlog')
      renderCollection()

      await waitFor(() => expect(screen.getByText('Alphabetical')).toBeTruthy())
      expect(screen.getByText('[BACKLOG]').closest('button').className).toContain('active')
    })

    it('falls back to defaults when localStorage holds a value outside the known option set', async () => {
      localStorage.setItem('cd_sort_by', 'not-a-real-mode')
      localStorage.setItem('cd_status_filter', 'not-a-real-status')
      renderCollection()

      await waitFor(() => expect(screen.getByText('Timeline')).toBeTruthy())
      expect(screen.getByText('[ALL]').closest('button').className).toContain('active')
    })

    it('persists a sort change so it survives a reload', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      fireEvent.click(screen.getByText('My Rating'))

      expect(localStorage.getItem('cd_sort_by')).toBe('rating')
    })

    it('offers a separate "Steam Rating" sort alongside the renamed "My Rating", so the two can never be confused', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      expect(screen.getByText('My Rating')).toBeTruthy()
      fireEvent.click(screen.getByText('Steam Rating'))

      expect(localStorage.getItem('cd_sort_by')).toBe('steamRating')
      await waitFor(() => expect(screen.getByText('Steam Rating')).toBeTruthy())
    })

    it('persists a status filter change so it survives a reload', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      fireEvent.click(screen.getByText('[BACKLOG]'))

      expect(localStorage.getItem('cd_status_filter')).toBe('Backlog')
    })
  })

  describe('Longest/Shortest sort', () => {
    const lengthGames = [
      { id: 'a', title: 'Short Game', year: 2000, developer: '', status: 'Backlog', tags: [], journal: '', lengthHours: 2 },
      { id: 'b', title: 'Long Game', year: 2001, developer: '', status: 'Backlog', tags: [], journal: '', lengthHours: 40 },
      { id: 'c', title: 'Unknown Length Game', year: 2002, developer: '', status: 'Backlog', tags: [], journal: '' },
      { id: 'd', title: 'Mid Game', year: 2003, developer: '', status: 'Backlog', tags: [], journal: '', lengthHours: 10 }
    ]

    const titlesInOrder = () => [...document.querySelectorAll('.cd-game-title')].map(el => el.textContent)

    it('sorts Longest first, with an unknown length pushed last rather than treated as longest', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(lengthGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Short Game')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      fireEvent.click(screen.getByText('Longest'))

      await waitFor(() => {
        expect(titlesInOrder()).toEqual(['Long Game', 'Mid Game', 'Short Game', 'Unknown Length Game'])
      })
    })

    it('sorts Shortest first, with an unknown length pushed last rather than treated as shortest', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(lengthGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Short Game')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      fireEvent.click(screen.getByText('Shortest'))

      await waitFor(() => {
        expect(titlesInOrder()).toEqual(['Short Game', 'Mid Game', 'Long Game', 'Unknown Length Game'])
      })
    })
  })

  describe('Price (Asc)/(Desc) sort', () => {
    const priceGames = [
      { id: 'a', title: 'Cheap Game', year: 2000, developer: '', status: 'Backlog', tags: [], journal: '', price: 2.99 },
      { id: 'b', title: 'Pricey Game', year: 2001, developer: '', status: 'Backlog', tags: [], journal: '', price: 49.99 },
      { id: 'c', title: 'Unknown Price Game', year: 2002, developer: '', status: 'Backlog', tags: [], journal: '' },
      { id: 'd', title: 'Mid Game', year: 2003, developer: '', status: 'Backlog', tags: [], journal: '', price: 14.99 }
    ]

    const titlesInOrder = () => [...document.querySelectorAll('.cd-game-title')].map(el => el.textContent)

    it('sorts cheapest first in Price (Asc), with an unknown price pushed last rather than treated as free', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(priceGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Cheap Game')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      fireEvent.click(screen.getByText('Price (Asc)'))

      await waitFor(() => {
        expect(titlesInOrder()).toEqual(['Cheap Game', 'Mid Game', 'Pricey Game', 'Unknown Price Game'])
      })
    })

    it('sorts priciest first in Price (Desc), with an unknown price still pushed last, not treated as most expensive', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce(priceGames)
      renderCollection()
      await waitFor(() => expect(screen.getByText('Cheap Game')).toBeTruthy())

      fireEvent.click(screen.getByText('Timeline'))
      fireEvent.click(screen.getByText('Price (Desc)'))

      await waitFor(() => {
        expect(titlesInOrder()).toEqual(['Pricey Game', 'Mid Game', 'Cheap Game', 'Unknown Price Game'])
      })
    })
  })

  describe('sort menu keyboard navigation', () => {
    it('opens the menu and moves focus through the options with arrow keys', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      const trigger = screen.getByText('Timeline').closest('button')
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })

      await waitFor(() => {
        expect(document.activeElement.textContent).toBe('Timeline')
        expect(document.activeElement.className).toContain('cd-sort-option')
      })

      fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
      expect(document.activeElement.textContent).toBe('Recently Added')

      // Wraps from the last option back to the first.
      fireEvent.keyDown(document.activeElement, { key: 'End' })
      expect(document.activeElement.textContent).toBe('Price (Desc)')
      fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
      expect(document.activeElement.textContent).toBe('Timeline')
    })

    it('selects the focused option on Enter and returns focus to the trigger', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      const trigger = screen.getByText('Timeline').closest('button')
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })
      await waitFor(() => expect(document.activeElement.className).toContain('cd-sort-option'))

      fireEvent.keyDown(document.activeElement, { key: 'ArrowDown' })
      expect(document.activeElement.textContent).toBe('Recently Added')
      fireEvent.click(document.activeElement)

      await waitFor(() => {
        expect(screen.getByText('Recently Added')).toBeTruthy()
        expect(document.activeElement).toBe(trigger)
      })
    })

    it('closes the menu and returns focus to the trigger on Escape', async () => {
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())

      const trigger = screen.getByText('Timeline').closest('button')
      trigger.focus()
      fireEvent.keyDown(trigger, { key: 'ArrowDown' })
      await waitFor(() => expect(document.activeElement.className).toContain('cd-sort-option'))

      fireEvent.keyDown(document.activeElement, { key: 'Escape' })

      await waitFor(() => {
        expect(document.querySelector('.cd-sort-menu')).toBeNull()
        expect(document.activeElement).toBe(trigger)
      })
    })
  })

  describe('Ignored games are excluded from every normal view', () => {
    const ignoredGame = {
      id: '3', title: 'Skipped Title', year: 2027, developer: 'Some Studio',
      status: 'Backlog', tags: [], journal: '', releaseStatus: 'Ignored'
    }

    it('never appears on the Timeline, even under [ALL]', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce([...games, ignoredGame])
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())
      expect(screen.queryByText('Skipped Title')).toBeNull()
    })

    it('never appears under any RELEASE filter', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce([...games, ignoredGame])
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())
      fireEvent.click(screen.getByText(/^FILTERS/))
      for (const release of ['Any', 'Coming Soon']) {
        fireEvent.click(within(screen.getByRole('group', { name: 'RELEASE' })).getByText(release))
        expect(screen.queryByText('Skipped Title')).toBeNull()
      }
    })

    it('is not counted in Stats\' TOTAL ENTRIES', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce([...games, ignoredGame])
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())
      fireEvent.click(screen.getByLabelText('Stats view'))
      await waitFor(() => expect(screen.getByText('TOTAL ENTRIES')).toBeTruthy())
      // Only the 2 active-collection games count, not the 3rd (Ignored) one.
      expect(screen.getByText('TOTAL ENTRIES').closest('.cd-stat-box').textContent).toContain('2')
    })

    it('never appears in a search, the sale banner or the release banner', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce([
        ...games, { ...ignoredGame, discountPercent: 0.8, price: 1, releasedAt: new Date().toISOString() }
      ])
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())
      expect(document.body.textContent).not.toContain('Skipped Title')
      fireEvent.click(screen.getByLabelText('Now view'))
      expect(screen.getByText(/ON SALE!/).textContent).toMatch(/^1 BACKLOG GAME /) // The Last Express's own
      expect(screen.queryByText(/JUST RELEASED/)).toBeNull()
      expect(document.body.textContent).not.toContain('Skipped Title')
      fireEvent.click(screen.getByLabelText('Collection view'))
      fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'Skipped' } })
      await waitFor(() => expect(screen.queryByText('Monkey Island')).toBeNull())
      expect(document.querySelectorAll('.cd-game-title')).toHaveLength(0)
    })

    it('still shows up on the Watchlist, in its own IGNORED section', async () => {
      const { McpConnector } = await import('./lib/mcp-connector')
      McpConnector.getGames.mockResolvedValueOnce([...games, ignoredGame])
      renderCollection()
      await waitFor(() => expect(screen.getByText('Monkey Island')).toBeTruthy())
      fireEvent.click(screen.getByLabelText('Watchlist view'))
      await waitFor(() => expect(screen.getByText('[+] IGNORED (1)')).toBeTruthy())
      fireEvent.click(screen.getByText('[+] IGNORED (1)'))
      expect(screen.getByText('Skipped Title')).toBeTruthy()
    })
  })
})
