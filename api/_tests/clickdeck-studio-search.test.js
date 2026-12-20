// api/clickdeck-studio-search.js backs Click Deck's "Find New Games": per followed studio
// it scrapes Steam's search page (quoted + raw term), then verifies each hit's developer
// or publisher through appdetails before returning it. These tests pin the gates (method,
// origin, rate), the 400 on a missing studio list, the search/verify pipeline (exclusions,
// the per-studio cap, the developer check, type and 20-year-old filters, the shape of a
// candidate) and what a network failure turns into. The real _shared.js guards and _lib
// resolvers run; fetch and the politeness delays (fake timers, pinned clock) are stubbed.
//
// Lives in api/_tests/, not beside the handler: every api/*.js is a Vercel function.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../clickdeck-studio-search.js'
import { appIdOfReviewUrl } from '../_lib/clickdeckReviews.js'

function makeRes() {
  const res = { statusCode: null, body: null }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  return res
}

let ipCounter = 0
async function call({ method = 'POST', headers = {}, body = { studios: [{ name: 'Wadjet Eye Games' }] }, ip } = {}) {
  const res = makeRes()
  const req = { method, body, headers: { 'x-forwarded-for': ip ?? `10.3.0.${++ipCounter}`, ...headers } }
  const p = handler(req, res)
  await vi.runAllTimersAsync()
  await p
  return res
}

// Review summaries come from IStoreBrowseService/GetItems (see _lib/clickdeckReviews.js).
const REVIEW_PATH = '/IStoreBrowseService/GetItems/v1/'
const storeItem = (url, reviews) =>
  Response.json({ response: { store_items: [{ id: appIdOfReviewUrl(url), success: 1, reviews: { summary_filtered: reviews } }] } })
const reviewCalls = (fetchMock, appId) =>
  fetchMock.mock.calls.map(([u]) => String(u))
    .filter((u) => new URL(u).pathname === REVIEW_PATH)
    .filter((u) => appId === undefined || appIdOfReviewUrl(u) === appId)

const searchHtml = (ids) => ids.map((id) => `<a data-ds-appid="${id}">`).join('')

// Routes by URL. search: { [decoded term]: [appIds] }; details: { [appId]: appdetails `data` | null }.
function steam({ search = {}, details = {}, reviews = { review_count: 100, percent_positive: 90, review_score: 8, review_score_label: 'Very Positive' } } = {}) {
  return vi.fn(async (url) => {
    const u = new URL(url)
    if (u.pathname === '/search/') {
      return new Response(searchHtml(search[u.searchParams.get('term')] || []))
    }
    if (u.pathname === '/api/appdetails') {
      const id = u.searchParams.get('appids')
      const data = details[id]
      return Response.json({ [id]: data ? { success: true, data } : { success: false } })
    }
    if (u.pathname === REVIEW_PATH) {
      return storeItem(url, reviews)
    }
    throw new Error(`unexpected url ${url}`)
  })
}

const game = (extra = {}) => ({
  type: 'game',
  name: 'Some Game',
  developers: ['Wadjet Eye Games'],
  publishers: ['Wadjet Eye Games'],
  release_date: { coming_soon: false, date: '12 Mar, 2024' },
  price_overview: { final: 1999 },
  short_description: 'A point and click adventure.',
  genres: [],
  ...extra,
})

const urlsOf = (fetchMock, path) =>
  fetchMock.mock.calls.map(([u]) => new URL(u)).filter((u) => u.pathname.startsWith(path))

let fetchMock
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'))
  fetchMock = steam()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('gates', () => {
  it('rejects anything but POST with 405', async () => {
    const res = await call({ method: 'GET' })
    expect(res.statusCode).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a foreign origin with 403, accepts localhost and *.coneofcold.vercel.app', async () => {
    const foreign = await call({ headers: { origin: 'https://evil.example' } })
    expect(foreign.statusCode).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
    expect((await call({ headers: { origin: 'http://localhost:5173' } })).statusCode).toBe(200)
    expect((await call({ headers: { origin: 'https://app.coneofcold.vercel.app' } })).statusCode).toBe(200)
  })

  it('answers 429 once one IP passes 20 calls in the window', async () => {
    const ip = '192.0.2.77'
    const codes = []
    for (let i = 0; i < 21; i++) codes.push((await call({ ip })).statusCode)
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true)
    expect(codes[20]).toBe(429)
  })

  it('answers 400 for a missing, empty or non-array studios list, and searches nothing', async () => {
    for (const body of [{}, { studios: [] }, { studios: 'Wadjet' }, '{not json']) {
      expect((await call({ body })).statusCode).toBe(400)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('parses a string body', async () => {
    const res = await call({ body: JSON.stringify({ studios: [{ name: 'X' }] }) })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ candidates: [] })
  })
})

describe('search', () => {
  it('searches the raw name and the quoted phrase, with the raw name never normalized', async () => {
    await call()
    const terms = urlsOf(fetchMock, '/search/').map((u) => u.searchParams.get('term')).sort()
    expect(terms).toEqual(['"Wadjet Eye Games"', 'Wadjet Eye Games'])
  })

  it('skips a studio with no name', async () => {
    const res = await call({ body: { studios: [{}, null, { valueTier: 3 }] } })
    expect(res.body).toEqual({ candidates: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns no candidates, and makes no appdetails call, when nothing is found', async () => {
    const res = await call()
    expect(res.body).toEqual({ candidates: [] })
    expect(urlsOf(fetchMock, '/api/appdetails')).toHaveLength(0)
  })

  it('treats a failed search page as empty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
    const res = await call()
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ candidates: [] })
  })

  it('dedupes by appid, quoted hits first, and honours excludeAppIds', async () => {
    fetchMock = steam({
      search: { '"Wadjet Eye Games"': ['1', '2'], 'Wadjet Eye Games': ['2', '3', '4'] },
      details: { 1: game(), 2: game(), 3: game(), 4: game() },
    })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ body: { studios: [{ name: 'Wadjet Eye Games' }], excludeAppIds: [2, '4'] } })
    expect(res.body.candidates.map((c) => c.appId)).toEqual([1, 3])
    expect(urlsOf(fetchMock, '/api/appdetails').map((u) => u.searchParams.get('appids'))).toEqual(['1', '3'])
  })

  it('caps one studio at 15 hits before the appdetails pass', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => String(100 + i))
    fetchMock = steam({ search: { 'Wadjet Eye Games': ids } })
    vi.stubGlobal('fetch', fetchMock)
    await call()
    expect(urlsOf(fetchMock, '/api/appdetails')).toHaveLength(15)
  })

  it('attributes a hit to the first studio that surfaced it', async () => {
    fetchMock = steam({
      search: { '"Alpha"': ['7'], 'Alpha': ['7'], '"Beta"': ['7'], 'Beta': ['7'] },
      details: { 7: game({ developers: ['Beta'], publishers: [] }) },
    })
    vi.stubGlobal('fetch', fetchMock)
    // Alpha claims appid 7 first, so the developer check runs against Alpha and fails.
    const res = await call({ body: { studios: [{ name: 'Alpha' }, { name: 'Beta' }] } })
    expect(res.body.candidates).toEqual([])
  })
})

describe('verification', () => {
  const run = async (data, studio = { name: 'Wadjet Eye Games' }) => {
    fetchMock = steam({ search: { [studio.name]: ['10'] }, details: { 10: data } })
    vi.stubGlobal('fetch', fetchMock)
    return call({ body: { studios: [studio] } })
  }

  it('keeps a game whose developer matches, ignoring accents, case and corporate suffixes', async () => {
    const res = await run(game({ developers: ['Wadjet Eye'], publishers: [] }), { name: 'WADJET EYE GAMES' })
    expect(res.body.candidates).toHaveLength(1)
    const acc = await run(game({ developers: ['Microids'], publishers: [] }), { name: 'Microïds' })
    expect(acc.body.candidates).toHaveLength(1)
  })

  it('matches on the publisher, or on the studio steamDeveloper alias', async () => {
    expect((await run(game({ developers: ['Someone'], publishers: ['Wadjet Eye Games'] }))).body.candidates).toHaveLength(1)
    const alias = await run(game({ developers: ['Dave Gilbert'], publishers: [] }), { name: 'Wadjet Eye Games', steamDeveloper: 'Dave Gilbert' })
    expect(alias.body.candidates).toHaveLength(1)
  })

  it('drops a game by another developer, and a weak containment match', async () => {
    expect((await run(game({ developers: ['Totally Other'], publishers: ['Else'] }))).body.candidates).toEqual([])
    // "Wadjet Eye Games" -> wadjeteye (9) vs a 20-char field containing it: 9/20 < 0.5
    const weak = await run(game({ developers: ['Wadjet Eye Mega Holdings'], publishers: [] }))
    expect(weak.body.candidates).toEqual([])
  })

  it('drops a hit whose appdetails failed or that is not a game', async () => {
    expect((await run(null)).body.candidates).toEqual([])
    expect((await run(game({ type: 'dlc' }))).body.candidates).toEqual([])
    expect((await run(game({ type: 'demo' }))).body.candidates).toEqual([])
  })

  it('drops a released game more than 20 years old, by date or by bare year', async () => {
    expect((await run(game({ release_date: { coming_soon: false, date: '1 Jan, 2004' } }))).body.candidates).toEqual([])
    expect((await run(game({ release_date: { coming_soon: false, date: 'Q1 2004' } }))).body.candidates).toEqual([])
    expect((await run(game({ release_date: { coming_soon: false, date: '1 Jan, 2008' } }))).body.candidates).toHaveLength(1)
    expect((await run(game({ release_date: { coming_soon: false, date: 'Q1 2008' } }))).body.candidates).toHaveLength(1)
  })

  it('never ages out a Coming Soon game, and shows "To be announced" as TBA', async () => {
    const soon = await run(game({ release_date: { coming_soon: true, date: 'Q1 2001' } }))
    expect(soon.body.candidates[0].comingSoon).toBe(true)
    const tba = await run(game({ release_date: { coming_soon: true, date: 'To be announced' } }))
    expect(tba.body.candidates[0]).toMatchObject({ releaseDateString: 'TBA', year: null })
  })

  it('builds the candidate: price in dollars, tier, developer, header image fallback, review summary', async () => {
    const res = await run(game(), { name: 'Wadjet Eye Games', valueTier: 2 })
    const c = res.body.candidates[0]
    expect(c).toMatchObject({
      appId: 10,
      title: 'Some Game',
      developer: 'Wadjet Eye Games',
      matchedStudio: 'Wadjet Eye Games',
      studioTier: 2,
      comingSoon: false,
      releaseDateString: '12 Mar, 2024',
      year: 2024,
      price: 19.99,
      headerImage: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/10/header.jpg',
      shortDescription: 'A point and click adventure.',
      steamReviewPercent: 90,
      steamReviewDesc: 'Very Positive',
      steamReviewCount: 100,
      reviewCheckedAt: expect.stringMatching(/^2026-06-15T12:00:\d\d\.\d{3}Z$/),
    })
    expect(Array.isArray(c.tags)).toBe(true)
    expect(c.tags.length).toBeLessThanOrEqual(7)
  })

  it('leaves price null without price_overview and tier null when the studio sends none or a non-number', async () => {
    const res = await run(game({ price_overview: undefined }), { name: 'Wadjet Eye Games', valueTier: 'high' })
    expect(res.body.candidates[0]).toMatchObject({ price: null, studioTier: null })
  })

  it('fetches reviews for a released game only, leaving the fields undefined for Coming Soon', async () => {
    const soon = await run(game({ release_date: { coming_soon: true, date: 'Q4 2027' } }))
    expect(reviewCalls(fetchMock)).toHaveLength(0)
    const c = soon.body.candidates[0]
    expect(c.steamReviewPercent).toBeUndefined()
    expect(c.steamReviewCount).toBeUndefined()
    expect(c.reviewCheckedAt).toBeUndefined()
    await run(game())
    expect(reviewCalls(fetchMock)).toHaveLength(1)
  })
})

describe('upstream failure', () => {
  it('turns a network error into a 502 carrying the message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('socket hang up') }))
    const res = await call()
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Discovery failed: socket hang up')
  })

  it('skips a candidate whose appdetails call returned non-OK, keeping the rest', async () => {
    const base = steam({
      search: { 'Wadjet Eye Games': ['1', '2'] },
      details: { 1: game(), 2: game() },
    })
    vi.stubGlobal('fetch', vi.fn(async (url) =>
      new URL(url).searchParams.get('appids') === '1' && new URL(url).pathname === '/api/appdetails'
        ? new Response('', { status: 500 })
        : base(url)))
    const res = await call()
    expect(res.statusCode).toBe(200)
    expect(res.body.candidates.map((c) => c.appId)).toEqual([2])
  })
})
