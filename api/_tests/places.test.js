// api/places.js is Wanderlist's server-side proxy to Google Places (New): the key
// lives only in GOOGLE_PLACES_KEY, and without it the handler answers 501 so the app
// falls back to a plain-text Place field. These tests pin the gates (method, origin,
// rate), that 501 fallback, both actions' request shape and response mapping, and
// what an upstream error or network failure turns into. The real _shared.js guards
// run — only fetch and the env key are stubbed.
//
// Lives in api/_tests/, not beside the handler: every api/*.js is a Vercel function.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../places.js'

function makeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  res.send = (text) => { res.body = text; return res }
  res.setHeader = (k, v) => { res.headers[k] = v; return res }
  return res
}

let ipCounter = 0
// A fresh IP per call keeps the module-level rate limiter from leaking between tests.
function call({ method = 'POST', headers = {}, body = { action: 'autocomplete', input: 'Lisb' }, ip } = {}) {
  const res = makeRes()
  const req = {
    method,
    body,
    headers: { 'x-forwarded-for': ip ?? `10.2.0.${++ipCounter}`, ...headers },
  }
  return handler(req, res).then(() => res)
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } })

let fetchMock
beforeEach(() => {
  vi.stubEnv('GOOGLE_PLACES_KEY', 'test-key')
  fetchMock = vi.fn(async () => json({ suggestions: [] }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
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
    const ip = '192.0.2.88'
    const codes = []
    for (let i = 0; i < 21; i++) codes.push((await call({ ip })).statusCode)
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true)
    expect(codes[20]).toBe(429)
  })

  it('answers 501 with configured:false when GOOGLE_PLACES_KEY is unset, and calls nothing', async () => {
    vi.stubEnv('GOOGLE_PLACES_KEY', '')
    const res = await call()
    expect(res.statusCode).toBe(501)
    expect(res.body.configured).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 400 for an unknown or missing action', async () => {
    expect((await call({ body: { action: 'nearby' } })).statusCode).toBe(400)
    expect((await call({ body: {} })).statusCode).toBe(400)
    expect((await call({ body: null })).statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('treats an unparseable string body as empty — 400, not a throw', async () => {
    const res = await call({ body: '{not json' })
    expect(res.statusCode).toBe(400)
    expect(res.body.message).toMatch(/unknown action/i)
  })
})

describe('autocomplete', () => {
  it('POSTs the input to Places (New) with the key in a header, never the URL', async () => {
    await call({ body: { action: 'autocomplete', input: 'Lisb' } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://places.googleapis.com/v1/places:autocomplete')
    expect(url).not.toContain('test-key')
    expect(init.method).toBe('POST')
    expect(init.headers['X-Goog-Api-Key']).toBe('test-key')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ input: 'Lisb' })
  })

  it('forwards a session token when given, and coerces a missing input to ""', async () => {
    await call({ body: { action: 'autocomplete', sessionToken: 'sess-1' } })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ input: '', sessionToken: 'sess-1' })
  })

  it('parses a JSON string body the same as an object', async () => {
    await call({ body: JSON.stringify({ action: 'autocomplete', input: 'Porto' }) })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ input: 'Porto' })
  })

  it('maps placePrediction suggestions, dropping query predictions and ones without a placeId', async () => {
    fetchMock.mockImplementation(async () => json({
      suggestions: [
        { placePrediction: { placeId: 'p1', text: { text: 'Lisbon, Portugal' } } },
        { queryPrediction: { text: { text: 'lisbon restaurants' } } },
        { placePrediction: { text: { text: 'No id' } } },
        { placePrediction: { placeId: 'p2' } },
      ],
    }))
    const res = await call()
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({
      configured: true,
      predictions: [
        { description: 'Lisbon, Portugal', placeId: 'p1' },
        { description: '', placeId: 'p2' },
      ],
    })
  })

  it('answers an empty list when Google returns no suggestions field', async () => {
    fetchMock.mockImplementation(async () => json({}))
    const res = await call()
    expect(res.body).toEqual({ configured: true, predictions: [] })
  })

  it("turns an upstream error into a 502 carrying Google's message", async () => {
    fetchMock.mockImplementation(async () => json({ error: { message: 'API key not valid.' } }, 400))
    const res = await call()
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('API key not valid.')
  })

  it('falls back to the status when an upstream error body is not JSON', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>oops</html>', { status: 503 }))
    const res = await call()
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Places autocomplete failed (503)')
  })
})

describe('details', () => {
  it('answers 400 without a placeId and calls nothing', async () => {
    const res = await call({ body: { action: 'details' } })
    expect(res.statusCode).toBe(400)
    expect(res.body.message).toMatch(/placeId/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('GETs the encoded place with the field mask and the session token', async () => {
    fetchMock.mockImplementation(async () => json({}))
    await call({ body: { action: 'details', placeId: 'abc/def?x', sessionToken: 's t' } })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://places.googleapis.com/v1/places/abc%2Fdef%3Fx?sessionToken=s%20t')
    expect(init.method).toBeUndefined()
    expect(init.headers['X-Goog-Api-Key']).toBe('test-key')
    expect(init.headers['X-Goog-FieldMask']).toBe('id,displayName,formattedAddress,location,googleMapsUri')
  })

  it('omits the query string without a session token', async () => {
    fetchMock.mockImplementation(async () => json({}))
    await call({ body: { action: 'details', placeId: 'p1' } })
    expect(fetchMock.mock.calls[0][0]).toBe('https://places.googleapis.com/v1/places/p1')
  })

  it("maps the place to name, address and Google's own Maps link", async () => {
    fetchMock.mockImplementation(async () => json({
      displayName: { text: 'Time Out Market' },
      formattedAddress: 'Av. 24 de Julho 49, Lisboa',
      location: { latitude: 38.707, longitude: -9.146 },
      googleMapsUri: 'https://maps.google.com/?cid=123',
    }))
    const res = await call({ body: { action: 'details', placeId: 'p1' } })
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({
      configured: true,
      place: { name: 'Time Out Market', address: 'Av. 24 de Julho 49, Lisboa', mapsUrl: 'https://maps.google.com/?cid=123' },
    })
  })

  it('falls back to the address for the name, and builds a Maps search link from the coordinates', async () => {
    fetchMock.mockImplementation(async () => json({
      formattedAddress: 'Rua Augusta, Lisboa',
      location: { latitude: 38.71, longitude: -9.137 },
    }))
    const res = await call({ body: { action: 'details', placeId: 'p1' } })
    expect(res.body.place).toEqual({
      name: 'Rua Augusta, Lisboa',
      address: 'Rua Augusta, Lisboa',
      mapsUrl: 'https://www.google.com/maps/search/?api=1&query=38.71,-9.137',
    })
  })

  it('answers empty strings when Google returns a bare place', async () => {
    fetchMock.mockImplementation(async () => json({ id: 'p1' }))
    const res = await call({ body: { action: 'details', placeId: 'p1' } })
    expect(res.body.place).toEqual({ name: '', address: '', mapsUrl: '' })
  })

  it('turns an upstream error into a 502, with a status fallback', async () => {
    fetchMock.mockImplementation(async () => json({ error: { message: 'Not found: place p9' } }, 404))
    let res = await call({ body: { action: 'details', placeId: 'p9' } })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Not found: place p9')

    fetchMock.mockImplementation(async () => new Response('', { status: 500 }))
    res = await call({ body: { action: 'details', placeId: 'p9' } })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Place details failed (500)')
  })
})

describe('network failure', () => {
  it('becomes a 502, not a throw, for either action', async () => {
    fetchMock.mockImplementation(async () => { throw new Error('getaddrinfo ENOTFOUND') })
    let res = await call()
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Places proxy error: getaddrinfo ENOTFOUND')

    res = await call({ body: { action: 'details', placeId: 'p1' } })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toMatch(/^Places proxy error:/)
  })
})
