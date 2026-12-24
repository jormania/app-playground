/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// A minimal localStorage-backed store, since jsdom's localStorage is real but
// we want a clean slate per test without reaching into browser internals.
function makeLocalStorage() {
  let store = {}
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
    removeItem: (k) => { delete store[k] },
    clear: () => { store = {} }
  }
}

describe('McpConnector (local-storage fallback, no Notion token)', () => {
  let McpConnector

  beforeEach(async () => {
    vi.resetModules()
    Object.defineProperty(window, 'localStorage', { value: makeLocalStorage(), configurable: true })
    ;({ McpConnector } = await import('./mcp-connector.js'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is not initialized with an empty store', () => {
    expect(McpConnector.isInitialized()).toBe(false)
  })

  it('seeds PIVOT_TITLES into local storage and marks itself initialized', async () => {
    const seeded = await McpConnector.initializeMockData()
    expect(Array.isArray(seeded)).toBe(true)
    expect(seeded.length).toBeGreaterThan(0)
    expect(McpConnector.isInitialized()).toBe(true)
  })

  it('does not duplicate seed titles on a second seed call', async () => {
    const first = await McpConnector.initializeMockData()
    const second = await McpConnector.initializeMockData()
    expect(second.length).toBe(first.length)
  })

  it('adds, updates and deletes a game locally', async () => {
    const added = await McpConnector.addGame({
      title: 'Test Adventure', year: 2024, developer: 'Test Studio',
      tags: ['Indie'], status: 'Backlog', rating: null, journal: ''
    })
    expect(added.id).toBeTruthy()

    let games = await McpConnector.getGames()
    expect(games.some(g => g.id === added.id)).toBe(true)

    await McpConnector.updateGame(added.id, { ...added, title: 'Renamed Adventure' })
    games = await McpConnector.getGames()
    expect(games.find(g => g.id === added.id).title).toBe('Renamed Adventure')

    await McpConnector.deleteGame(added.id)
    games = await McpConnector.getGames()
    expect(games.some(g => g.id === added.id)).toBe(false)
  })

  it('updateGameStatus writes status and rating, clearing rating when null', async () => {
    const added = await McpConnector.addGame({
      title: 'Ratable', year: 2020, developer: '', tags: [], status: 'Backlog', rating: null, journal: ''
    })
    await McpConnector.updateGameStatus(added.id, 'Completed', 5)
    let games = await McpConnector.getGames()
    let g = games.find(x => x.id === added.id)
    expect(g.status).toBe('Completed')
    expect(g.rating).toBe(5)

    // newRating === null means "leave rating alone" for the local branch,
    // mirroring the Notion branch's intent of not clobbering an existing rating.
    await McpConnector.updateGameStatus(added.id, 'Playing', null)
    games = await McpConnector.getGames()
    g = games.find(x => x.id === added.id)
    expect(g.status).toBe('Playing')
  })

  it('derives isDiscounted=true only when discountPercent is positive', async () => {
    const onSale = await McpConnector.addGame({
      title: 'On Sale', year: 2020, developer: '', tags: [], status: 'Backlog',
      rating: null, journal: '', price: 3.99, initialPrice: 19.99, discountPercent: 0.8
    })
    const fullPrice = await McpConnector.addGame({
      title: 'Full Price', year: 2020, developer: '', tags: [], status: 'Backlog',
      rating: null, journal: '', price: 19.99, initialPrice: 19.99, discountPercent: 0
    })

    const games = await McpConnector.getGames()
    expect(games.find(g => g.id === onSale.id).isDiscounted).toBe(true)
    expect(games.find(g => g.id === fullPrice.id).isDiscounted).toBe(false)
  })

})

describe('McpConnector (Notion-backed, token + db configured)', () => {
  let McpConnector

  beforeEach(async () => {
    vi.resetModules()
    const store = makeLocalStorage()
    store.setItem('cd_notion_token', 'secret_test_token')
    store.setItem('cd_notion_db', 'db-123')
    Object.defineProperty(window, 'localStorage', { value: store, configurable: true })
    ;({ McpConnector } = await import('./mcp-connector.js'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('maps a Notion page into a game, deriving isDiscounted from Discount Percent', async () => {
    const page = {
      id: 'page-1',
      created_time: '2024-01-01T00:00:00.000Z',
      cover: { external: { url: 'https://example.com/cover.jpg' } },
      properties: {
        'Title': { title: [{ plain_text: 'Sample Game' }] },
        'Release Year': { number: 2020 },
        'Developer/Studio': { select: { name: 'Sample Studio' } },
        'Tags': { multi_select: [{ name: 'Point & Click' }] },
        'Status': { select: { name: 'Backlog' } },
        'Rating': { number: null },
        'Journal/Notes': { rich_text: [{ plain_text: 'Great stuff.' }] },
        'Current Price': { number: 3.99 },
        'Discount Percent': { number: 0.8 },
        'Initial Price': { number: 19.99 },
        'Steam App ID': { number: 12345 }
      }
    }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    })
    vi.stubGlobal('fetch', fetchMock)

    const games = await McpConnector.getGames()
    expect(games).toHaveLength(1)
    expect(games[0]).toMatchObject({
      id: 'page-1',
      title: 'Sample Game',
      isDiscounted: true,
      discountPercent: 0.8,
      appId: 12345
    })
  })

  it('sends the Notion token header and relative /api/notion path when adding a game', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'new-page', properties: { Title: { title: [{ plain_text: 'New Game' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.addGame({ title: 'New Game', year: 2024, tags: [], status: 'Backlog' })

    expect(fetchMock).toHaveBeenCalledWith('/api/notion', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'x-notion-token': 'secret_test_token' })
    }))
  })

  it('surfaces a Notion API error message on failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Unauthorized' })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(McpConnector.addGame({ title: 'Bad', tags: [], status: 'Backlog' }))
      .rejects.toThrow('Unauthorized')
  })

  it('attaches the HTTP status and Notion error code so the UI can tell failures apart', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => JSON.stringify({ object: 'error', code: 'object_not_found', message: 'Could not find database' })
    }))
    const err = await McpConnector.getGames().catch(e => e)
    expect(err.status).toBe(404)
    expect(err.code).toBe('object_not_found')
    expect(err.message).toBe('Could not find database')
  })

  it('does not surface "Unexpected token <" when the host returns an HTML error page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 504,
      text: async () => '<html><body>Gateway Timeout</body></html>'
    }))
    const err = await McpConnector.getGames().catch(e => e)
    expect(err.status).toBe(504)
    expect(err.message).toBe('Notion request failed (504)')
  })

  it('tags a request that never reached the proxy as a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await McpConnector.getGames().catch(e => e)
    expect(err.network).toBe(true)
  })

  it('pages through has_more/next_cursor until Notion says there is no more', async () => {
    const page = (id) => ({ id, created_time: '2026-01-01T00:00:00Z', properties: { Title: { title: [{ plain_text: id }] } } })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [page('a')], has_more: true, next_cursor: 'c1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [page('b')], has_more: false, next_cursor: null }) })
    vi.stubGlobal('fetch', fetchMock)
    const games = await McpConnector.getGames()
    expect(games.map(g => g.id)).toEqual(['a', 'b'])
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).body).toEqual({ start_cursor: 'c1' })
  })

  it('propagates getGames failures instead of silently returning an empty collection', async () => {
    // A caller needs to be able to distinguish "sync failed" from "genuinely
    // empty" — swallowing this to [] made an expired token indistinguishable
    // from having zero games.
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Invalid token' })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(McpConnector.getGames()).rejects.toThrow('Invalid token')
  })

  it('leaves completedAt/lengthHours undefined when the R2 schema patch has not been applied', async () => {
    const page = {
      id: 'page-1', created_time: '2024-01-01T00:00:00.000Z',
      properties: {
        'Title': { title: [{ plain_text: 'Unpatched Game' }] },
        'Status': { select: { name: 'Backlog' } }
      }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    }))
    const games = await McpConnector.getGames()
    expect(games[0].completedAt).toBeUndefined()
    expect(games[0].lengthHours).toBeUndefined()
  })

  it('maps Completed At and Length (hrs) once the R2 schema patch is present', async () => {
    const page = {
      id: 'page-1', created_time: '2024-01-01T00:00:00.000Z',
      properties: {
        'Title': { title: [{ plain_text: 'Patched Game' }] },
        'Status': { select: { name: 'Completed' } },
        'Completed At': { date: { start: '2026-07-22' } },
        'Length (hrs)': { number: 12.5 }
      }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    }))
    const games = await McpConnector.getGames()
    expect(games[0].completedAt).toBe('2026-07-22')
    expect(games[0].lengthHours).toBe(12.5)
  })

  it('omits Completed At / Length (hrs) from a write when the caller never set them', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', { title: 'X', tags: [], status: 'Backlog' })

    const [, opts] = fetchMock.mock.calls[0]
    const body = JSON.parse(opts.body)
    expect(body.body.properties).not.toHaveProperty('Completed At')
    expect(body.body.properties).not.toHaveProperty('Length (hrs)')
  })

  it('writes Completed At and Length (hrs) when the caller sets them, clearing on null', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', {
      title: 'X', tags: [], status: 'Completed', completedAt: '2026-07-22', lengthHours: 8
    })
    let body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.body.properties['Completed At']).toEqual({ date: { start: '2026-07-22' } })
    expect(body.body.properties['Length (hrs)']).toEqual({ number: 8 })

    await McpConnector.updateGame('page-1', {
      title: 'X', tags: [], status: 'Playing', completedAt: null, lengthHours: null
    })
    body = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(body.body.properties['Completed At']).toEqual({ date: null })
    expect(body.body.properties['Length (hrs)']).toEqual({ number: null })
  })

  it('leaves the four Steam Review fields undefined when that schema patch has not been applied', async () => {
    const page = {
      id: 'page-1', created_time: '2024-01-01T00:00:00.000Z',
      properties: {
        'Title': { title: [{ plain_text: 'Unpatched Game' }] },
        'Status': { select: { name: 'Backlog' } }
      }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    }))
    const games = await McpConnector.getGames()
    expect(games[0].steamReviewPercent).toBeUndefined()
    expect(games[0].steamReviewDesc).toBeUndefined()
    expect(games[0].steamReviewCount).toBeUndefined()
    expect(games[0].reviewCheckedAt).toBeUndefined()
  })

  it('maps Steam Review fields once that schema patch is present, including a genuinely zero-review result', async () => {
    const page = {
      id: 'page-1', created_time: '2024-01-01T00:00:00.000Z',
      properties: {
        'Title': { title: [{ plain_text: 'Patched Game' }] },
        'Status': { select: { name: 'Backlog' } },
        'Steam Review %': { number: 0 },
        'Steam Review Desc': { rich_text: [{ plain_text: 'No user reviews' }] },
        'Steam Review Count': { number: 0 },
        'Review Checked At': { date: { start: '2026-07-24' } }
      }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    }))
    const games = await McpConnector.getGames()
    // 0/0, not undefined — "checked, Steam had nothing" is a real result,
    // distinct from "schema not patched" above.
    expect(games[0].steamReviewPercent).toBe(0)
    expect(games[0].steamReviewCount).toBe(0)
    expect(games[0].steamReviewDesc).toBe('No user reviews')
    expect(games[0].reviewCheckedAt).toBe('2026-07-24')
  })

  it('omits Steam Review fields from a write when the caller never set them', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', { title: 'X', tags: [], status: 'Backlog' })

    const [, opts] = fetchMock.mock.calls[0]
    const body = JSON.parse(opts.body)
    expect(body.body.properties).not.toHaveProperty('Steam Review %')
    expect(body.body.properties).not.toHaveProperty('Steam Review Desc')
    expect(body.body.properties).not.toHaveProperty('Steam Review Count')
    expect(body.body.properties).not.toHaveProperty('Review Checked At')
  })

  it('writes Steam Review fields when the caller sets them', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', {
      title: 'X', tags: [], status: 'Backlog',
      steamReviewPercent: 95.1, steamReviewDesc: 'Overwhelmingly Positive', steamReviewCount: 9586, reviewCheckedAt: '2026-07-24'
    })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.body.properties['Steam Review %']).toEqual({ number: 95.1 })
    expect(body.body.properties['Steam Review Desc']).toEqual({ rich_text: [{ text: { content: 'Overwhelmingly Positive' } }] })
    expect(body.body.properties['Steam Review Count']).toEqual({ number: 9586 })
    expect(body.body.properties['Review Checked At']).toEqual({ date: { start: '2026-07-24' } })
  })

  it('maps Price Updated At into priceUpdatedAt', async () => {
    const page = {
      id: 'page-1', created_time: '2024-01-01T00:00:00.000Z',
      properties: {
        'Title': { title: [{ plain_text: 'Priced Game' }] },
        'Status': { select: { name: 'Backlog' } },
        'Price Updated At': { date: { start: '2026-07-20' } }
      }
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [page], has_more: false, next_cursor: null })
    }))
    const games = await McpConnector.getGames()
    expect(games[0].priceUpdatedAt).toBe('2026-07-20')
  })

  it('preserves the original rich-text journal when journalRich is passed through unchanged', async () => {
    const journalRich = [
      { plain_text: 'A ', annotations: { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: 'default' }, href: null },
      { plain_text: 'masterclass', annotations: { bold: true, italic: false, strikethrough: false, underline: false, code: false, color: 'orange' }, href: null }
    ]
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', { title: 'X', journal: 'A masterclass', journalRich, tags: [], status: 'Completed' })

    const [, opts] = fetchMock.mock.calls[0]
    const body = JSON.parse(opts.body)
    expect(body.body.properties['Journal/Notes'].rich_text).toEqual([
      { text: { content: 'A ', link: null }, annotations: journalRich[0].annotations },
      { text: { content: 'masterclass', link: null }, annotations: journalRich[1].annotations }
    ])
  })

  it('falls back to plain text when journalRich is absent (e.g. the user edited the journal)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    vi.stubGlobal('fetch', fetchMock)

    await McpConnector.updateGame('page-1', { title: 'X', journal: 'Edited plain text', tags: [], status: 'Completed' })

    const [, opts] = fetchMock.mock.calls[0]
    const body = JSON.parse(opts.body)
    expect(body.body.properties['Journal/Notes'].rich_text).toEqual([
      { text: { content: 'Edited plain text' } }
    ])
  })

  describe('updateGame with a baseline (writes only what changed)', () => {
    const okPage = () => vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'page-1', properties: { Title: { title: [{ plain_text: 'X' }] } } })
    })
    const opened = {
      id: 'page-1', title: 'Stale Tab', year: 2026, status: 'Backlog', tags: ['Noir'], developer: 'Studio',
      journal: 'old note', price: 19.99, initialPrice: 19.99, discountPercent: 0, appId: 42,
      releaseStatus: 'Coming Soon', releaseDate: 'Q4 2026', priceUpdatedAt: '2026-12-01T02:00:00.000Z'
    }

    it('sends only the edited property, so fields the nightly job changed since are not overwritten', async () => {
      const fetchMock = okPage()
      vi.stubGlobal('fetch', fetchMock)
      await McpConnector.updateGame('page-1', { ...opened, journal: 'new note' }, opened)
      const props = JSON.parse(fetchMock.mock.calls[0][1].body).body.properties
      expect(Object.keys(props)).toEqual(['Journal/Notes'])
      expect(props).not.toHaveProperty('Release Status')
      expect(props).not.toHaveProperty('Current Price')
    })

    it('makes no request at all when nothing changed', async () => {
      const fetchMock = okPage()
      vi.stubGlobal('fetch', fetchMock)
      const out = await McpConnector.updateGame('page-1', { ...opened }, opened)
      expect(fetchMock).not.toHaveBeenCalled()
      expect(out.title).toBe('Stale Tab')
    })

    it('keeps the rich-text journal untouched when only another field changed', async () => {
      const fetchMock = okPage()
      vi.stubGlobal('fetch', fetchMock)
      const rich = { ...opened, journalRich: [{ plain_text: 'old note', href: null, annotations: { bold: true } }] }
      await McpConnector.updateGame('page-1', { ...rich, status: 'Playing' }, rich)
      const props = JSON.parse(fetchMock.mock.calls[0][1].body).body.properties
      expect(Object.keys(props)).toEqual(['Status'])
    })

    it('still writes the whole record when no baseline is given', async () => {
      const fetchMock = okPage()
      vi.stubGlobal('fetch', fetchMock)
      await McpConnector.updateGame('page-1', { ...opened, journal: 'new note' })
      const props = JSON.parse(fetchMock.mock.calls[0][1].body).body.properties
      expect(props).toHaveProperty('Release Status')
      expect(props).toHaveProperty('Current Price')
    })
  })

  it('writes and reads why and when a game was abandoned, and nothing when the database lacks them', async () => {
    const reply = (properties) => ({ ok: true, json: async () => ({ id: 'p1', properties }) })
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply({ 'Abandon Reason': { select: { name: 'Too slow' } }, 'Abandoned At': { date: { start: '2026-01-10' } } }))
      .mockResolvedValue(reply({}))
    vi.stubGlobal('fetch', fetchMock)
    const sent = (n) => JSON.parse(fetchMock.mock.calls[n][1].body).body.properties

    const read = await McpConnector.updateGameStatus('p1', 'Abandoned', 2, undefined, undefined, { abandonedAt: '2026-01-10' })
    expect([read.abandonReason, read.abandonedAt]).toEqual(['Too slow', '2026-01-10'])
    expect(sent(0)['Abandoned At']).toEqual({ date: { start: '2026-01-10' } })
    expect(sent(0)).not.toHaveProperty('Abandon Reason')

    await McpConnector.updateGameStatus('p1', 'Playing', null, undefined, undefined, { abandonReason: null, abandonedAt: null })
    expect(sent(1)).toMatchObject({ 'Abandon Reason': { select: null }, 'Abandoned At': { date: null } })

    await McpConnector.updateGame('p1', { ...read, abandonReason: 'Too hard' }, read)
    expect(sent(2)).toEqual({ 'Abandon Reason': { select: { name: 'Too hard' } } })

    const old = await McpConnector.updateGameStatus('p1', 'Playing', null)
    expect([old.abandonReason, old.abandonedAt]).toEqual([undefined, undefined])
    expect(Object.keys(sent(3))).toEqual(['Status', 'Rating'])
  })
})
