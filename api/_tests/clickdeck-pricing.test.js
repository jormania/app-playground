// api/clickdeck-pricing.js is the nightly cron: Notion rows -> Steam appdetails (one App
// ID per request) -> Notion PATCH, then a journal pass, then a summary persisted to KV.
// These tests pin the gates (?status origin/rate, config 501, cron-secret 401), the
// Notion pagination, the per-app Steam loop tolerating a failure, the PATCH it builds,
// and what an upstream Notion failure turns into. The real _shared.js and _lib resolvers
// run; fetch, KV and the 250 ms politeness delays (fake timers) are stubbed.
//
// Lives in api/_tests/, not beside the handler: every api/*.js is a Vercel function.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const kv = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), configured: vi.fn() }))
vi.mock('../_lib/kv.js', () => ({
  kvGet: kv.get, kvSet: kv.set, kvConfigured: kv.configured,
}))

import handler, { dbFingerprint } from '../clickdeck-pricing.js'

function makeRes() {
  const res = { statusCode: null, body: null }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  return res
}

let ipCounter = 0
async function call({ query = {}, headers = {}, ip } = {}) {
  const res = makeRes()
  const req = { method: 'GET', query, headers: { 'x-forwarded-for': ip ?? `10.2.0.${++ipCounter}`, ...headers } }
  const p = handler(req, res)
  await vi.runAllTimersAsync()
  await p
  return res
}

const page = (id, appId, extra = {}) => ({
  id,
  properties: {
    Title: { title: [{ plain_text: `Game ${appId}` }] },
    'Steam App ID': { number: appId },
    'Current Price': { number: 10 },
    'Initial Price': { number: 10 },
    'Discount Percent': { number: 0 },
    'Release Status': { select: { name: 'Released' } },
    // Recent, so the 7-day review recheck stays off and Steam is hit once per game.
    'Review Checked At': { date: { start: new Date().toISOString() } },
    ...extra,
  },
})

const steamOk = (appId, final, initial = final, discount = 0) => ({
  [String(appId)]: { success: true, data: { price_overview: { final, initial, discount_percent: discount } } },
})

let fetchMock, notionPages, steamByApp, patches
function route(url, init) {
  url = String(url)
  if (url.includes('api.notion.com') && url.endsWith('/query')) {
    const body = JSON.parse(init.body)
    if (body.filter.property === 'Journal/Notes') return Response.json({ results: [], has_more: false })
    const idx = body.start_cursor ? Number(body.start_cursor) : 0
    const hasMore = idx + 1 < notionPages.length
    return Response.json({ results: notionPages[idx], has_more: hasMore, next_cursor: hasMore ? String(idx + 1) : null })
  }
  if (url.includes('api.notion.com/v1/pages/')) {
    patches.push({ url, init })
    return new Response('{}', { status: 200 })
  }
  if (url.includes('store.steampowered.com/api/appdetails')) {
    const appId = new URL(url).searchParams.get('appids')
    const r = steamByApp[appId]
    return r === 'fail' ? new Response('no', { status: 500 }) : Response.json(r)
  }
  throw new Error(`unexpected fetch ${url}`)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubEnv('CLICKDECK_NOTION_TOKEN', 'ntok')
  vi.stubEnv('CLICKDECK_DB_ID', 'db1')
  vi.stubEnv('CRON_SECRET', 'shh')
  kv.get.mockReset().mockResolvedValue(null)
  kv.set.mockReset().mockResolvedValue(true)
  kv.configured.mockReset().mockReturnValue(true)
  notionPages = [[]]
  steamByApp = {}
  patches = []
  fetchMock = vi.fn(async (url, init) => route(url, init))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('?status=1', () => {
  it('rejects a foreign origin with 403 and never reads KV', async () => {
    const res = await call({ query: { status: '1' }, headers: { origin: 'https://evil.example' } })
    expect(res.statusCode).toBe(403)
    expect(kv.get).not.toHaveBeenCalled()
  })

  it('answers 429 once one IP passes 20 calls', async () => {
    const ip = '192.0.2.88'
    const codes = []
    for (let i = 0; i < 21; i++) codes.push((await call({ query: { status: '1' }, ip })).statusCode)
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true)
    expect(codes[20]).toBe(429)
  })

  it('returns the last run, the last attempt and whether KV is configured, without needing the cron secret', async () => {
    kv.get.mockImplementation(async (key) => key === 'clickdeck:pricing:last-run' ? { processed: 3 } : { status: 'failed', error: 'x' })
    const res = await call({ query: { status: '1' } })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ kvConfigured: true, lastRun: { processed: 3 }, lastAttempt: { status: 'failed', error: 'x' }, dbFingerprint: null })
    expect(kv.get).toHaveBeenCalledWith('clickdeck:pricing:last-run')
    expect(kv.get).toHaveBeenCalledWith('clickdeck:pricing:last-attempt')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('exposes only the last four hex digits of the cron database id', async () => {
    vi.stubEnv('CLICKDECK_DB_ID', '1234ABCD-1234-1234-1234-12345678beef')
    const res = await call({ query: { status: '1' } })
    expect(res.body.dbFingerprint).toBe('beef')
    expect(JSON.stringify(res.body)).not.toMatch(/1234abcd/i)
  })

  it('fingerprints only a well-formed id', () => {
    expect(dbFingerprint('0123456789abcdef0123456789abcdef')).toBe('cdef')
    expect(dbFingerprint('db1')).toBeNull()
    expect(dbFingerprint(undefined)).toBeNull()
  })
})

describe('config and auth gates', () => {
  it('answers 501 when the Notion token or database id is missing', async () => {
    vi.stubEnv('CLICKDECK_DB_ID', '')
    const res = await call()
    expect(res.statusCode).toBe(501)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 401 without the cron secret, and accepts it as Bearer or ?secret=', async () => {
    expect((await call()).statusCode).toBe(401)
    expect((await call({ headers: { authorization: 'Bearer wrong' } })).statusCode).toBe(401)
    expect((await call({ headers: { authorization: 'Bearer shh' } })).statusCode).toBe(200)
    expect((await call({ query: { secret: 'shh' } })).statusCode).toBe(200)
    expect((await call({ query: { key: 'shh' } })).statusCode).toBe(200)
  })

  it('skips the auth check for ?test=1', async () => {
    expect((await call({ query: { test: '1' } })).statusCode).toBe(200)
  })

  it('?test=1 is a dry run: it reports what it would write but sends no PATCH and records nothing', async () => {
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 599, 999, 40) }
    const res = await call({ query: { test: '1' } })
    expect(res.statusCode).toBe(200)
    expect(res.body).toMatchObject({ dryRun: true, processed: 1, checked: 1, priceChanges: 1, successfullyPatched: 1 })
    expect(patches).toHaveLength(0)
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
    expect(kv.set).not.toHaveBeenCalled()
  })

  it('?test=1 never PATCHes a journal either', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).endsWith('/query') && JSON.parse(init.body).filter.property === 'Journal/Notes') {
        return Response.json({ results: [{ id: 'j1', properties: { 'Journal/Notes': { rich_text: [{ plain_text: 'A story of murder and mystery.', text: { content: 'A story of murder and mystery.' }, annotations: {} }] } } }], has_more: false })
      }
      return route(url, init)
    })
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 1000) }
    const res = await call({ query: { test: '1' } })
    expect(res.body.journalsDramatized).toBe(1)
    expect(patches).toHaveLength(0)
  })

  it('?journals=1 styles the journals alone, behind the same secret', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).endsWith('/query')) return Response.json({ results: [{ id: 'j1', properties: { Title: { title: [{ plain_text: 'Loom' }] }, 'Journal/Notes': { rich_text: [{ text: { content: 'A story of murder and mystery.' }, annotations: {} }] } } }], has_more: false })
      return route(url, init)
    })
    kv.get.mockResolvedValue({ checked: 5, journalsDramatized: 0 })
    expect((await call({ query: { journals: '1' } })).statusCode).toBe(401)
    expect(patches).toHaveLength(0)
    const res = await call({ query: { journals: '1' }, headers: { authorization: 'Bearer shh' } })
    expect(res.body).toMatchObject({ journalsRead: 1, journalsDramatized: 1, highlightsAdded: 1, styledGames: ['Loom'] })
    expect(patches).toHaveLength(1)
    expect(kv.set).toHaveBeenCalledTimes(1)
    expect(kv.set).toHaveBeenCalledWith('clickdeck:pricing:last-run', expect.objectContaining({ checked: 5, journalsDramatized: 1 }))
  })

  it('runs unauthenticated when no CRON_SECRET is configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await call()).statusCode).toBe(200)
  })
})

describe('the sync', () => {
  const auth = { headers: { authorization: 'Bearer shh' } }

  it('reports "no games" and writes nothing when no row has an App ID', async () => {
    const res = await call(auth)
    expect(res.statusCode).toBe(200)
    expect(res.body.message).toMatch(/No games with Steam App IDs/)
    expect(kv.set).not.toHaveBeenCalledWith('clickdeck:pricing:last-run', expect.anything())
    expect(kv.set).toHaveBeenLastCalledWith('clickdeck:pricing:last-attempt', expect.objectContaining({ status: 'ok' }))
  })

  it('follows Notion pagination past the first page', async () => {
    notionPages = [[page('p1', 100)], [page('p2', 200)]]
    steamByApp = { 100: steamOk(100, 1000), 200: steamOk(200, 2000) }
    const res = await call(auth)
    expect(res.body.processed).toBe(2)
    const queries = fetchMock.mock.calls.filter(([u, i]) => String(u).endsWith('/query') && i?.body && JSON.parse(i.body).filter.property === 'Steam App ID')
    expect(queries).toHaveLength(2)
    expect(JSON.parse(queries[1][1].body).start_cursor).toBe('1')
  })

  it('asks Steam about one App ID per request', async () => {
    notionPages = [[page('p1', 100), page('p2', 200)]]
    steamByApp = { 100: steamOk(100, 1000), 200: steamOk(200, 2000) }
    await call(auth)
    const steam = fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('appdetails'))
    expect(steam).toHaveLength(2)
    expect(steam.every((u) => !/appids=\d+,/.test(u))).toBe(true)
  })

  it('PATCHes the converted price with the Notion headers, and records the run in KV', async () => {
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 599, 999, 40) }
    const res = await call(auth)
    expect(patches).toHaveLength(1)
    expect(patches[0].url).toBe('https://api.notion.com/v1/pages/p1')
    expect(patches[0].init.method).toBe('PATCH')
    expect(patches[0].init.headers.Authorization).toBe('Bearer ntok')
    expect(patches[0].init.headers['Notion-Version']).toBe('2022-06-28')
    const props = JSON.parse(patches[0].init.body).properties
    expect(props['Current Price']).toEqual({ number: 5.99 })
    expect(props['Discount Percent']).toEqual({ number: 0.4 })
    expect(res.statusCode).toBe(200)
    expect(res.body).toMatchObject({ processed: 1, checked: 1, priceChanges: 1, successfullyPatched: 1, releaseFlips: 0 })
    expect(kv.set).toHaveBeenCalledWith('clickdeck:pricing:last-run', res.body)
  })

  it('skips a game whose Steam call fails and still handles the rest', async () => {
    notionPages = [[page('p1', 100), page('p2', 200)]]
    steamByApp = { 100: 'fail', 200: steamOk(200, 2000) }
    const res = await call(auth)
    expect(res.body).toMatchObject({ processed: 2, checked: 1, successfullyPatched: 1 })
    expect(patches.map((p) => p.url)).toEqual(['https://api.notion.com/v1/pages/p2'])
  })

  it('does not count a PATCH Notion refuses', async () => {
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 1000) }
    fetchMock.mockImplementation(async (url, init) =>
      String(url).includes('/v1/pages/') ? new Response('nope', { status: 400 }) : route(url, init))
    const res = await call(auth)
    expect(res.statusCode).toBe(200)
    expect(res.body).toMatchObject({ checked: 1, successfullyPatched: 0 })
  })

  it('turns a failed Notion query into a 502 carrying the status', async () => {
    fetchMock.mockImplementation(async () => new Response('boom', { status: 500 }))
    const res = await call(auth)
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toMatch(/Notion query failed \(500\)/)
    expect(kv.set).not.toHaveBeenCalledWith('clickdeck:pricing:last-run', expect.anything())
    expect(kv.set).toHaveBeenLastCalledWith('clickdeck:pricing:last-attempt', expect.objectContaining({ status: 'failed', error: expect.stringMatching(/Notion query failed/) }))
  })

  it('marks the attempt running first, then ok after a completed run', async () => {
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 1000) }
    await call(auth)
    const attempts = kv.set.mock.calls.filter(([k]) => k === 'clickdeck:pricing:last-attempt').map(([, v]) => v.status)
    expect(attempts).toEqual(['running', 'ok'])
  })

  it('a KV outage does not fail an otherwise good run', async () => {
    notionPages = [[page('p1', 100)]]
    steamByApp = { 100: steamOk(100, 1000) }
    kv.set.mockRejectedValue(new Error('kv down'))
    const res = await call(auth)
    expect(res.statusCode).toBe(200)
    expect(res.body.successfullyPatched).toBe(1)
  })

  it('turns a network failure into a 502', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'))
    const res = await call(auth)
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('socket hang up')
  })
})
