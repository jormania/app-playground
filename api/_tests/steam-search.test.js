// api/steam-search.js is Click Deck's Steam proxy, four modes on one function (the
// Vercel cap). `mode=length` has its own file, steam-search-length.test.js; this one pins
// the other three and the gates in front of all four: the method, origin and rate
// checks; `?term=` relaying Steam's storesearch verbatim; `?appId=` returning a cover
// URL and a review summary, skipping reviews only for a game Steam confirms is Coming
// Soon; `?appids=` building the appdetails map one request per id, with a review
// summary attached to released entries; which mode wins when several params are set;
// and a network failure becoming a 502. The real _shared.js guards and _lib/
// clickdeckReviews.js run; fetch and the politeness delays (fake timers) are stubbed.
//
// Lives in api/_tests/, not beside the handler: every api/*.js is a Vercel function.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../steam-search.js'
import { appIdOfReviewUrl } from '../_lib/clickdeckReviews.js'

function makeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  res.send = (text) => { res.body = text; return res }
  res.setHeader = (k, v) => { res.headers[k] = v; return res }
  return res
}

let ipCounter = 0
async function call(query, { method = 'GET', headers = {}, ip } = {}) {
  const res = makeRes()
  const req = { method, query, headers: { 'x-forwarded-for': ip ?? `10.4.0.${++ipCounter}`, ...headers }, socket: {} }
  const p = handler(req, res)
  await vi.runAllTimersAsync()
  await p
  return res
}

const REVIEWS = { review_count: 200, percent_positive: 75, review_score: 5, review_score_label: 'Mostly Positive' }
// Review summaries come from IStoreBrowseService/GetItems (see _lib/clickdeckReviews.js).
const REVIEW_PATH = '/IStoreBrowseService/GetItems/v1/'
const storeItem = (url, reviews) =>
  Response.json({ response: { store_items: [{ id: appIdOfReviewUrl(url), success: 1, reviews: { summary_filtered: reviews } }] } })
const reviewCalls = (fetchMock, appId) =>
  fetchMock.mock.calls.map(([u]) => String(u))
    .filter((u) => new URL(u).pathname === REVIEW_PATH)
    .filter((u) => appId === undefined || appIdOfReviewUrl(u) === appId)


// Routes by URL. details: { [appId]: appdetails `data` | null (success:false) | 'http-500' }.
function steam({ search = { status: 200, text: '{"total":1,"items":[{"id":1}]}' }, details = {}, reviews = REVIEWS } = {}) {
  return vi.fn(async (url) => {
    const u = new URL(url)
    if (u.pathname === '/api/storesearch/') return new Response(search.text, { status: search.status })
    if (u.pathname === '/api/appdetails') {
      const id = u.searchParams.get('appids')
      const d = details[id]
      if (d === 'http-500') return new Response('oops', { status: 500 })
      return Response.json({ [id]: d ? { success: true, data: d } : { success: false } })
    }
    if (u.pathname === REVIEW_PATH) return storeItem(url, reviews)
    throw new Error(`unexpected url ${url}`)
  })
}

const urlsOf = (fetchMock, path) =>
  fetchMock.mock.calls.map(([u]) => new URL(u)).filter((u) => u.pathname.startsWith(path))

const released = (extra = {}) => ({ name: 'Released', header_image: 'https://cdn.example/h.jpg', release_date: { coming_soon: false, date: '1 Jan, 2024' }, ...extra })
const comingSoon = (extra = {}) => ({ name: 'Soon', header_image: 'https://cdn.example/s.jpg', release_date: { coming_soon: true, date: 'Q3 2027' }, ...extra })

let fetchMock
beforeEach(() => {
  vi.useFakeTimers()
  fetchMock = steam()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('gates', () => {
  it('rejects anything but GET with 405, before any fetch', async () => {
    const res = await call({ term: 'x' }, { method: 'POST' })
    expect(res.statusCode).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a foreign origin with 403, accepts localhost and *.coneofcold.vercel.app', async () => {
    const foreign = await call({ term: 'x' }, { headers: { origin: 'https://evil.example' } })
    expect(foreign.statusCode).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
    expect((await call({ term: 'x' }, { headers: { origin: 'http://localhost:5173' } })).statusCode).toBe(200)
    expect((await call({ term: 'x' }, { headers: { origin: 'https://app.coneofcold.vercel.app' } })).statusCode).toBe(200)
  })

  it('answers 429 once one IP passes 20 calls in the window', async () => {
    const codes = []
    for (let i = 0; i < 21; i++) codes.push((await call({ term: 'x' }, { ip: '192.0.2.91' })).statusCode)
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true)
    expect(codes[20]).toBe(429)
  })

  it('answers 400 with no term, appId or appids, and fetches nothing', async () => {
    for (const query of [{}, undefined, { term: '' }, { term: ['a', 'b'] }]) {
      const res = await call(query)
      expect(res.statusCode).toBe(400)
      expect(res.body.message).toMatch(/term, appId or appids/)
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('?term= (storesearch relay)', () => {
  it('queries storesearch with the term encoded, in English and the US store', async () => {
    await call({ term: 'Obra Dinn & co' })
    const [u] = urlsOf(fetchMock, '/api/storesearch/')
    expect(u.host).toBe('store.steampowered.com')
    expect(u.searchParams.get('term')).toBe('Obra Dinn & co')
    expect(u.searchParams.get('l')).toBe('english')
    expect(u.searchParams.get('cc')).toBe('US')
  })

  it('relays the body verbatim as JSON with the upstream status', async () => {
    const res = await call({ term: 'x' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toBe('application/json')
    expect(res.body).toBe('{"total":1,"items":[{"id":1}]}')
  })

  it('passes an upstream error status through', async () => {
    vi.stubGlobal('fetch', steam({ search: { status: 503, text: '{"error":"busy"}' } }))
    const res = await call({ term: 'x' })
    expect(res.statusCode).toBe(503)
    expect(res.body).toBe('{"error":"busy"}')
  })

  it('turns an empty body into {}', async () => {
    vi.stubGlobal('fetch', steam({ search: { status: 200, text: '' } }))
    expect((await call({ term: 'x' })).body).toBe('{}')
  })

  it('turns a network failure into a 502 naming Steam', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNRESET') }))
    const res = await call({ term: 'x' })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Proxy could not reach Steam API: ECONNRESET')
  })
})

describe('?appId= (cover and review summary)', () => {
  it('asks appdetails for basic and release_date only, in the US store', async () => {
    fetchMock = steam({ details: { 620: released() } })
    vi.stubGlobal('fetch', fetchMock)
    await call({ appId: '620' })
    const [u] = urlsOf(fetchMock, '/api/appdetails')
    expect(u.searchParams.get('appids')).toBe('620')
    expect(u.searchParams.get('cc')).toBe('US')
    expect(u.searchParams.get('filters')).toBe('basic,release_date')
  })

  it('returns the header image and the review summary for a released game', async () => {
    fetchMock = steam({ details: { 620: released() } })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appId: '620' })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({
      coverUrl: 'https://cdn.example/h.jpg',
      reviewSummary: { percent: 75, count: 200, desc: 'Mostly Positive' },
    })
    expect(reviewCalls(fetchMock, 620)).toHaveLength(1)
  })

  it('skips the review call for a game Steam confirms is Coming Soon', async () => {
    fetchMock = steam({ details: { 9: comingSoon() } })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appId: '9' })
    expect(res.body).toEqual({ coverUrl: 'https://cdn.example/s.jpg', reviewSummary: null })
    expect(reviewCalls(fetchMock)).toHaveLength(0)
  })

  it('still fetches reviews when the release state is unclear', async () => {
    fetchMock = steam({ details: { 9: released({ release_date: undefined }) } })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appId: '9' })
    expect(res.body.reviewSummary).toEqual({ percent: 75, count: 200, desc: 'Mostly Positive' })
  })

  it('falls back to the CDN header URL when appdetails has no image or no success', async () => {
    fetchMock = steam({ details: { 5: released({ header_image: '' }) } })
    vi.stubGlobal('fetch', fetchMock)
    const fallback = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/5/header.jpg'
    expect((await call({ appId: '5' })).body.coverUrl).toBe(fallback)

    fetchMock = steam({ details: {} }) // success: false
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appId: '5' })
    expect(res.body.coverUrl).toBe(fallback)
    // An unknown app is not known to be Coming Soon, so reviews are still asked for.
    expect(reviewCalls(fetchMock, 5)).toHaveLength(1)
  })

  it('returns a null review summary when the review call fails, without failing the request', async () => {
    fetchMock = vi.fn(async (url) => {
      if (String(url).includes(REVIEW_PATH)) throw new Error('down')
      return Response.json({ 7: { success: true, data: released() } })
    })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appId: '7' })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ coverUrl: 'https://cdn.example/h.jpg', reviewSummary: null })
  })

  it('turns an appdetails network failure into a 502', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout') }))
    const res = await call({ appId: '7' })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Proxy could not reach Steam API: timeout')
  })
})

describe('?appids= (appdetails map)', () => {
  it('makes one appdetails request per valid id, with the widened filters', async () => {
    fetchMock = steam({ details: { 10: released(), 20: released() } })
    vi.stubGlobal('fetch', fetchMock)
    await call({ appids: '10, 20' })
    const calls = urlsOf(fetchMock, '/api/appdetails')
    expect(calls.map((u) => u.searchParams.get('appids'))).toEqual(['10', '20'])
    for (const u of calls) {
      expect(u.searchParams.get('cc')).toBe('US')
      expect(u.searchParams.get('filters')).toBe('basic,price_overview,release_date,genres,developers')
    }
  })

  it('drops ids that are not positive integers', async () => {
    fetchMock = steam({ details: { 10: released(), 30: released() } })
    vi.stubGlobal('fetch', fetchMock)
    await call({ appids: '10,abc,,-4,0,30' })
    expect(urlsOf(fetchMock, '/api/appdetails').map((u) => u.searchParams.get('appids'))).toEqual(['10', '30'])
  })

  it('answers 400 when no id survives, and fetches nothing', async () => {
    const res = await call({ appids: 'abc, ,-1,0' })
    expect(res.statusCode).toBe(400)
    expect(res.body.message).toBe('No valid appids provided.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('merges every entry into one map, attaching a review summary to released ones only', async () => {
    fetchMock = steam({ details: { 10: released(), 20: comingSoon(), 30: null } })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appids: '10,20,30' })
    expect(res.statusCode).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(['10', '20', '30'])
    expect(res.body['10']).toEqual({ success: true, data: released(), reviewSummary: { percent: 75, count: 200, desc: 'Mostly Positive' } })
    expect(res.body['20']).toEqual({ success: true, data: comingSoon() })
    expect(res.body['30']).toEqual({ success: false })
    expect(reviewCalls(fetchMock).map(appIdOfReviewUrl)).toEqual([10])
  })

  it('skips an id whose appdetails call is refused, keeping the rest', async () => {
    fetchMock = steam({ details: { 10: 'http-500', 20: released() } })
    vi.stubGlobal('fetch', fetchMock)
    const res = await call({ appids: '10,20' })
    expect(res.statusCode).toBe(200)
    expect(Object.keys(res.body)).toEqual(['20'])
  })

  it('waits between requests rather than firing them all at once', async () => {
    fetchMock = steam({ details: { 10: comingSoon(), 20: comingSoon() } })
    vi.stubGlobal('fetch', fetchMock)
    const res = makeRes()
    const p = handler({ method: 'GET', query: { appids: '10,20' }, headers: { 'x-forwarded-for': '10.4.9.1' }, socket: {} }, res)
    await vi.advanceTimersByTimeAsync(0)
    expect(urlsOf(fetchMock, '/api/appdetails')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(urlsOf(fetchMock, '/api/appdetails')).toHaveLength(2)
    await vi.runAllTimersAsync()
    await p
    expect(res.statusCode).toBe(200)
  })

  it('turns a network failure into a 502', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('EAI_AGAIN') }))
    const res = await call({ appids: '10' })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Proxy could not reach Steam API: EAI_AGAIN')
  })
})

describe('which mode answers', () => {
  it('takes appids over appId over term', async () => {
    fetchMock = steam({ details: { 10: comingSoon(), 7: comingSoon() } })
    vi.stubGlobal('fetch', fetchMock)
    await call({ appids: '10', appId: '7', term: 'x' })
    expect(urlsOf(fetchMock, '/api/appdetails').map((u) => u.searchParams.get('filters'))).toEqual(['basic,price_overview,release_date,genres,developers'])
    expect(urlsOf(fetchMock, '/api/storesearch/')).toHaveLength(0)

    fetchMock.mockClear()
    await call({ appId: '7', term: 'x' })
    expect(urlsOf(fetchMock, '/api/appdetails').map((u) => u.searchParams.get('filters'))).toEqual(['basic,release_date'])
    expect(urlsOf(fetchMock, '/api/storesearch/')).toHaveLength(0)
  })

  it('leaves mode=length to its own branch, never touching Steam', async () => {
    const res = await call({ mode: 'length' })
    expect(res.statusCode).toBe(400)
    expect(res.body.message).toBe('Missing search term.')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
