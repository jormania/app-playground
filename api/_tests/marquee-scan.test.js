// The endpoint's one piece of per-venue policy: a `movie` venue gets a 10-day
// horizon, everything else gets 120 (see api/_lib/marquee/scan.js's `horizonFor`).
// That rule lives in a pure function with its own tests; what's worth pinning
// here is that the ENDPOINT actually calls it per venue rather than applying one
// horizon to the whole batch — a mistake that wouldn't show up testing either
// piece alone.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('../_shared.js', async (importOriginal) => ({
  ...(await importOriginal()),
  originAllowed: () => true,
  rateLimited: () => false,
}))

vi.mock('../_lib/marquee/serverScan.js', () => ({
  runScheduledCheck: vi.fn(),
}))

const { default: handler } = await import('../marquee-scan.js')
const { runScheduledCheck } = await import('../_lib/marquee/serverScan.js')

function makeRes() {
  const res = { statusCode: null, body: null }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  return res
}

function call({ query = {}, headers = {} } = {}) {
  const res = makeRes()
  return handler({ method: 'GET', query, headers }, res).then(() => res)
}

/** Two schema.org Events on the one page: one 5 days out, one 40 days out. A
 *  movie venue should keep only the first; anything else keeps both. */
function eventPage(now) {
  const iso = (days) => new Date(now.getTime() + days * 86400000).toISOString().slice(0, 10)
  const event = (name, days) => JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Event', name, startDate: `${iso(days)}T19:00:00`,
  })
  // Padded past 500 bytes: the health gate treats a shorter body as a
  // placeholder page and calls the whole venue parser-broken before the
  // horizon rule this test is actually about ever gets a chance to run.
  return `<!-- ${'padding '.repeat(80)} -->
    <script type="application/ld+json">${event('Soon', 5)}</script>
    <script type="application/ld+json">${event('Later', 40)}</script>
  `
}

describe('marquee-scan: per-venue horizon', () => {
  it('limits a movie venue to 10 days but not a venue of any other category', async () => {
    const now = new Date()
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, text: async () => eventPage(now), json: async () => ({}) }))
    vi.stubGlobal('fetch', fetchImpl)

    const res = makeRes()
    await handler({
      method: 'POST',
      headers: { origin: 'http://localhost' },
      body: JSON.stringify({
        venues: [
          { id: 'cinema', name: 'A Cinema', url: 'https://example.com/a', adapter: 'jsonld', category: 'movie' },
          { id: 'hall', name: 'A Concert Hall', url: 'https://example.com/b', adapter: 'jsonld', category: 'concert' },
        ],
      }),
    }, res)

    vi.unstubAllGlobals()

    const [cinema, hall] = res.body.venues
    expect(cinema.events.map((e) => e.title)).toEqual(['Soon'])
    expect(hall.events.map((e) => e.title)).toEqual(['Soon', 'Later'])
  })
})

describe('?mode=cron — the manual diagnostic for the scheduled check', () => {
  let env
  beforeEach(() => {
    env = { ...process.env }
    runScheduledCheck.mockReset()
  })
  afterEach(() => { process.env = env })

  it('runs and returns the result for a caller carrying CRON_SECRET', async () => {
    process.env.CRON_SECRET = 'shh'
    runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [] })
    const res = await call({ query: { mode: 'cron' }, headers: { authorization: 'Bearer shh' } })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ configured: true, changes: [], venues: [] })
  })

  it('also accepts a manual call carrying the real Notion token', async () => {
    delete process.env.CRON_SECRET
    process.env.MARQUEE_NOTION_TOKEN = 'real-token'
    runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [] })
    const res = await call({ query: { mode: 'cron' }, headers: { 'x-notion-token': 'real-token' } })
    expect(res.statusCode).toBe(200)
  })

  it('refuses a caller with neither', async () => {
    process.env.CRON_SECRET = 'shh'
    const res = await call({ query: { mode: 'cron' }, headers: {} })
    expect(res.statusCode).toBe(401)
    expect(runScheduledCheck).not.toHaveBeenCalled()
  })

  it('reports a thrown scheduled check as a failure, not a silent 200', async () => {
    process.env.CRON_SECRET = 'shh'
    runScheduledCheck.mockRejectedValue(new Error('Notion query failed (401)'))
    const res = await call({ query: { mode: 'cron' }, headers: { authorization: 'Bearer shh' } })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toMatch(/Notion query failed/)
  })

  it('never reaches the mode=cron path from a POST scan request', async () => {
    // The two paths must stay distinguishable: a normal browser scan is a POST
    // with no mode, and must never accidentally answer with the cron shape.
    runScheduledCheck.mockResolvedValue({ configured: true, changes: [], venues: [] })
    const res = makeRes()
    await handler({ method: 'POST', headers: { origin: 'http://localhost' }, query: {}, body: JSON.stringify({ venues: [] }) }, res)
    expect(res.body.message).toMatch(/at least one venue/)
  })
})

// §9.98 — "Test source" before a venue is saved, and its history afterwards.
describe('marquee-scan: mode=test and mode=health', () => {
  const post = async (body) => {
    const res = makeRes()
    await handler({ method: 'POST', headers: { origin: 'http://localhost' }, body: JSON.stringify(body) }, res)
    return res
  }

  it('tests a generic JSON-LD page and says plainly what it found', async () => {
    const now = new Date()
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, headers: { get: () => 'text/html' }, text: async () => eventPage(now), json: async () => ({}),
    })))
    const res = await post({ mode: 'test', venue: { url: 'https://example.com/a', adapter: 'jsonld', category: 'concert' } })
    vi.unstubAllGlobals()
    expect(res.statusCode).toBe(200)
    expect(res.body.reader).toMatchObject({ id: 'jsonld', generic: true })
    expect(res.body.structured).toEqual({ ldBlocks: 2, ldEvents: 2 })
    expect(res.body.events).toBe(2)
    expect(res.body.samples.map((s) => s.title)).toEqual(['Soon', 'Later'])
    expect(res.body.trace[0]).toMatchObject({ status: 200, contentType: 'text/html' })
    // Two events is too few to call a reader proven.
    expect(res.body.trust.level).toBe('uncertain')
  })

  it('a generic reader on a page with no Events is not presented as working', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, headers: { get: () => 'text/html' }, text: async () => `<html>${'<p>Programul nostru</p>'.repeat(60)}</html>`, json: async () => ({}),
    })))
    const res = await post({ mode: 'test', venue: { url: 'https://example.com/a', adapter: 'jsonld' } })
    vi.unstubAllGlobals()
    expect(res.body.structured).toEqual({ ldBlocks: 0, ldEvents: 0 })
    expect(res.body.status).toBe('parser-broken')
    expect(res.body.trust.level).toBe('no')
  })

  it('a failed test reports its kind and HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, headers: { get: () => 'text/html' }, text: async () => '' })))
    const res = await post({ mode: 'test', venue: { url: 'https://example.com/gone', adapter: 'jsonld' } })
    vi.unstubAllGlobals()
    expect(res.body).toMatchObject({ status: 'unreachable', kind: 'not-found', http: 404 })
    expect(res.body.trust.level).toBe('no')
  })

  it('a test needs a URL and a reader', async () => {
    const res = await post({ mode: 'test', venue: { url: '' } })
    expect(res.statusCode).toBe(400)
  })

  it('every scan result carries a health verdict', async () => {
    const now = new Date()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, text: async () => eventPage(now), json: async () => ({}) })))
    const res = await post({ venues: [{ id: 'h', name: 'Hall', url: 'https://example.com/b', adapter: 'jsonld', category: 'concert' }] })
    vi.unstubAllGlobals()
    expect(res.body.venues[0].health).toMatchObject({ verdict: 'healthy', partial: false })
  })

  it('health answers only for the URLs asked about', async () => {
    const res = await post({ mode: 'health', urls: ['https://example.com/b'] })
    expect(res.statusCode).toBe(200)
    expect(res.body).toHaveProperty('health')
  })
})
