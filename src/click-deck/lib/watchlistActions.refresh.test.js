import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('./mcp-connector', () => ({
  McpConnector: {
    updateGame: vi.fn(),
    updateGameCover: vi.fn().mockResolvedValue(undefined)
  }
}))

import { McpConnector } from './mcp-connector'
import { refreshComingSoonGames } from './watchlistActions'

const steamEntry = (comingSoon) => ({
  success: true,
  data: { release_date: { coming_soon: comingSoon, date: comingSoon ? 'Q3 2027' : '1 Dec, 2026' }, header_image: '' }
})

describe('refreshComingSoonGames — partial failures', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

  it('keeps the games that saved and reports the one that did not, instead of failing the whole refresh', async () => {
    const games = [
      { id: 'a', title: 'Saves Fine', appId: 1, releaseStatus: 'Coming Soon', tags: [], journal: '' },
      { id: 'b', title: 'Write Fails', appId: 2, releaseStatus: 'Coming Soon', tags: [], journal: '' },
      { id: 'c', title: 'Also Fine', appId: 3, releaseStatus: 'Coming Soon', tags: [], journal: '' },
      { id: 'd', title: 'No App ID', releaseStatus: 'Coming Soon', tags: [], journal: '' }
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ 1: steamEntry(false), 2: steamEntry(true), 3: steamEntry(true) })
    }))
    McpConnector.updateGame
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Notion 502'))
      .mockResolvedValueOnce(undefined)

    const result = await refreshComingSoonGames(games)

    expect(result.checked).toBe(3)
    expect(result.updated.map(g => g.id)).toEqual(['a', 'c'])
    expect(result.flipped.map(g => g.id)).toEqual(['a'])
    expect(result.failed).toEqual([{ id: 'b', title: 'Write Fails', message: 'Notion 502' }])
    expect(result.skippedNoAppId).toBe(1)
  })

  it('writes the price it read in the same Steam response, so Price Updated At is true', async () => {
    const game = { id: 'a', title: 'Priced', appId: 1, releaseStatus: 'Coming Soon', tags: ['Noir'], journal: 'x', price: null }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ 1: { ...steamEntry(true), data: { ...steamEntry(true).data, price_overview: { final: 1499, initial: 1999, discount_percent: 25 } } } })
    }))
    McpConnector.updateGame.mockResolvedValue(undefined)
    const { updated } = await refreshComingSoonGames([game])
    expect(updated[0]).toMatchObject({ price: 14.99, initialPrice: 19.99, discountPercent: 0.25 })
    expect(updated[0].priceUpdatedAt).toBeTruthy()
    // The game as read is the baseline, so only the refresh's changes are written.
    expect(McpConnector.updateGame).toHaveBeenCalledWith('a', updated[0], game)
  })

  it('never turns "no price yet" into free, and keeps an existing price', async () => {
    const game = { id: 'a', title: 'Unpriced', appId: 1, releaseStatus: 'Coming Soon', tags: ['Noir'], journal: 'x', price: 9.99 }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ 1: steamEntry(true) }) }))
    McpConnector.updateGame.mockResolvedValue(undefined)
    const { updated } = await refreshComingSoonGames([game])
    expect(updated[0].price).toBe(9.99)
  })

  it('a confirmed free game is written as 0', async () => {
    const game = { id: 'a', title: 'Free', appId: 1, releaseStatus: 'Coming Soon', tags: ['Noir'], journal: 'x', price: null }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ 1: { ...steamEntry(false), data: { ...steamEntry(false).data, is_free: true } } })
    }))
    McpConnector.updateGame.mockResolvedValue(undefined)
    const { updated } = await refreshComingSoonGames([game])
    expect(updated[0].price).toBe(0)
  })
})
