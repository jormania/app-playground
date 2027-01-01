// api/notion-photo-proxy.js is two relays in one function: the default mode hands a
// signed Notion file URL's bytes back to the browser, and `mode=link-preview` fetches
// an arbitrary page for Silva and returns its Open Graph metadata. These tests pin the
// shared gates (method, origin, rate), the default mode's host allowlist — the only
// thing keeping it from being an open proxy — and its size cap, and the link-preview
// branch's SSRF guard, request shape and its rule that every failure is an empty
// preview rather than an error. The HTML parsing itself is api/_lib/linkPreview.test.js's.
// The real _shared.js guards run — only fetch is stubbed.
//
// Lives in api/_tests/, not beside the handler: every api/*.js is a Vercel function.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../notion-photo-proxy.js'

// Every hop of a preview is resolved and checked (api/_lib/linkPreview.js's
// assertPublicHost), so DNS is stubbed: public by default, overridable per test.
const dnsMock = vi.hoisted(() => ({ lookup: null }))
vi.mock('node:dns/promises', () => ({
  lookup: (...args) => dnsMock.lookup(...args),
}))

function makeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  res.send = (data) => { res.body = data; return res }
  res.setHeader = (k, v) => { res.headers[k] = v; return res }
  return res
}

const FILE = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/abc/photo.jpg?X-Amz-Signature=sig'
const PAGE = 'https://example.com/article'

let ipCounter = 0
// A fresh IP per call keeps the module-level rate limiter from leaking between tests.
function call({ method = 'GET', headers = {}, query = { url: FILE }, ip } = {}) {
  const res = makeRes()
  const req = {
    method,
    query,
    headers: { 'x-forwarded-for': ip ?? `10.2.0.${++ipCounter}`, ...headers },
  }
  return handler(req, res).then(() => res)
}

const preview = (url, query = {}) => call({ query: { mode: 'link-preview', url, ...query } })

let fetchMock
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(Buffer.from('jpegbytes'), {
    status: 200,
    headers: { 'content-type': 'image/jpeg' },
  }))
  vi.stubGlobal('fetch', fetchMock)
  dnsMock.lookup = vi.fn(async () => [{ address: '93.184.215.14', family: 4 }])
})
afterEach(() => { vi.unstubAllGlobals() })

describe('gates', () => {
  it('rejects anything but GET with 405', async () => {
    const res = await call({ method: 'POST' })
    expect(res.statusCode).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a foreign origin with 403, accepts localhost and *.coneofcold.vercel.app', async () => {
    expect((await call({ headers: { origin: 'https://evil.example' } })).statusCode).toBe(403)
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

  it('gates link-preview the same way', async () => {
    expect((await call({ method: 'POST', query: { mode: 'link-preview', url: PAGE } })).statusCode).toBe(405)
    expect((await call({ headers: { origin: 'https://evil.example' }, query: { mode: 'link-preview', url: PAGE } })).statusCode).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('default mode: relaying a Notion file', () => {
  it.each([
    ['missing', {}],
    ['array', { url: [FILE, FILE] }],
    ['unparseable', { url: 'not a url' }],
  ])('answers 400 for a %s url', async (_name, query) => {
    const res = await call({ query })
    expect(res.statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an arbitrary host', 'https://example.com/photo.jpg'],
    ['plain http to an allowed host', FILE.replace('https:', 'http:')],
    ['a lookalike S3 host', 'https://prod-files-secure.s3.us-west-2.amazonaws.com.evil.example/x.jpg'],
    ['a lookalike notion-static host', 'https://notion-static.com.evil.example/x.jpg'],
    ['a suffix-match of notion-static', 'https://evilnotion-static.com/x.jpg'],
    ['another S3 bucket', 'https://other-bucket.s3.us-west-2.amazonaws.com/x.jpg'],
  ])('refuses %s with 400 and never fetches it', async (_name, url) => {
    const res = await call({ query: { url } })
    expect(res.statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['Notion S3', FILE],
    ['notion-static.com', 'https://notion-static.com/x.png'],
    ['a notion-static.com subdomain', 'https://s3.notion-static.com/x.png'],
  ])('relays %s bytes with the upstream content type', async (_name, url) => {
    const res = await call({ query: { url } })
    expect(res.statusCode).toBe(200)
    expect(String(fetchMock.mock.calls[0][0])).toBe(new URL(url).href)
    expect(res.headers['Content-Type']).toBe('image/jpeg')
    expect(Buffer.isBuffer(res.body)).toBe(true)
    expect(res.body.toString()).toBe('jpegbytes')
  })

  const POSTER = 'https://images.metahub.space/poster/medium/tt0061184/img'
  it('relays a poster of Stremio’s, without following where a missing one leads', async () => {
    fetchMock.mockImplementation(async () => new Response(Buffer.from('webpbytes'), { headers: { 'content-type': 'image/webp' } }))
    const res = await call({ query: { url: POSTER } })
    expect([res.statusCode, res.headers['Content-Type']]).toEqual([200, 'image/webp'])
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })
    fetchMock.mockImplementation(async () => new Response(null, { status: 307, headers: { location: 'https://example.com/' } }))
    expect((await call({ query: { url: POSTER } })).statusCode).toBe(404)
  })
  it('goes on to the host the newest posters are on, once', async () => {
    const live = POSTER.replace('images', 'live')
    fetchMock.mockImplementation(async (u) => (String(u) === live ? new Response(Buffer.from('jpegbytes'), { headers: { 'content-type': 'image/jpeg' } }) : new Response(null, { status: 307, headers: { location: live } })))
    expect((await call({ query: { url: POSTER } })).statusCode).toBe(200)
    fetchMock.mockClear()
    fetchMock.mockImplementation(async (u) => new Response(null, { status: 307, headers: { location: String(u).includes('live') ? POSTER : live } }))
    expect((await call({ query: { url: POSTER } })).statusCode).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it.each([
    ['another path on that host', 'https://images.metahub.space/background/medium/tt0061184/img'],
    ['a query after it', `${POSTER}?next=https://example.com`],
    ['something that is no IMDb number', 'https://images.metahub.space/poster/medium/../../x/img'],
  ])('refuses %s', async (_name, url) => {
    expect((await call({ query: { url } })).statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('falls back to application/octet-stream with no upstream content type', async () => {
    fetchMock.mockImplementation(async () => new Response(new Uint8Array([1, 2, 3])))
    const res = await call()
    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toBe('application/octet-stream')
  })

  it('passes an upstream error status through, without the body', async () => {
    fetchMock.mockImplementation(async () => new Response('<Error>AccessDenied</Error>', { status: 403 }))
    const res = await call()
    expect(res.statusCode).toBe(403)
    expect(res.body).toEqual({ message: 'Could not fetch that file.' })
  })

  it('answers 413 above 8 MiB, and relays exactly 8 MiB', async () => {
    const MiB8 = 8 * 1024 * 1024
    fetchMock.mockImplementation(async () => new Response(new Uint8Array(MiB8 + 1)))
    expect((await call()).statusCode).toBe(413)
    fetchMock.mockImplementation(async () => new Response(new Uint8Array(MiB8)))
    const res = await call()
    expect(res.statusCode).toBe(200)
    expect(res.body.length).toBe(MiB8)
  })

  it('answers 502 when the file host cannot be reached', async () => {
    fetchMock.mockImplementation(async () => { throw new Error('ECONNRESET') })
    const res = await call()
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toMatch(/ECONNRESET/)
  })
})

describe('mode=link-preview', () => {
  const html = (head) => new Response(`<html><head>${head}</head><body></body></html>`, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })
  const EMPTY = {
    title: null,
    description: null,
    image: null,
    siteName: 'example.com',
    author: null,
    publishedYear: null,
    favicon: null,
    url: PAGE,
  }

  it.each([
    ['missing', undefined],
    ['array', [PAGE, PAGE]],
    ['unparseable', 'not a url'],
    ['non-http', 'ftp://example.com/file'],
    ['javascript:', 'javascript:alert(1)'],
  ])('answers 400 for a %s url', async (_name, url) => {
    const res = await preview(url)
    expect(res.statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    'http://localhost/admin',
    'http://127.0.0.1:8080/',
    'http://10.0.0.5/',
    'http://192.168.1.1/',
    'http://172.20.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://printer.local/',
    'http://[::1]/',
    'http://2130706433/',
    'http://0x7f.0.0.1/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:169.254.169.254]/',
    'http://100.64.0.1/',
    'http://0.0.0.0/',
    'http://intranet/',
    'http://metadata.google.internal/',
  ])('refuses the private host in %s with 400 and never fetches it', async (url) => {
    const res = await preview(url)
    expect(res.statusCode).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts plain http as well as https for a public host', async () => {
    fetchMock.mockImplementation(async () => html('<title>Plain</title>'))
    const res = await preview('http://example.com/article')
    expect(res.statusCode).toBe(200)
    expect(res.body.title).toBe('Plain')
  })

  it('fetches with a browser-ish UA, an HTML Accept, redirects handled by hand and an abort signal', async () => {
    fetchMock.mockImplementation(async () => html('<title>T</title>'))
    await preview(PAGE)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(PAGE)
    expect(init.redirect).toBe('manual')
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.headers['User-Agent']).toMatch(/SilvaLinkPreview/)
    expect(init.headers.Accept).toMatch(/text\/html/)
  })

  it('returns the parsed Open Graph metadata', async () => {
    fetchMock.mockImplementation(async () => html(
      '<meta property="og:title" content="A &amp; B">' +
      '<meta property="og:description" content="About it">' +
      '<meta property="og:image" content="/cover.jpg">' +
      '<meta property="og:site_name" content="Example">',
    ))
    const res = await preview(PAGE)
    expect(res.statusCode).toBe(200)
    expect(res.body).toMatchObject({
      title: 'A & B',
      description: 'About it',
      image: 'https://example.com/cover.jpg',
      siteName: 'Example',
      url: PAGE,
    })
  })

  it('answers 200 with an empty preview when the page is an error', async () => {
    fetchMock.mockImplementation(async () => new Response('nope', { status: 404, headers: { 'content-type': 'text/html' } }))
    const res = await preview(PAGE)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual(EMPTY)
  })

  it('answers 200 with an empty preview when the URL is not HTML', async () => {
    fetchMock.mockImplementation(async () => new Response('%PDF-1.7', { status: 200, headers: { 'content-type': 'application/pdf' } }))
    const res = await preview(PAGE)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual(EMPTY)
  })

  it('accepts an XHTML content type', async () => {
    fetchMock.mockImplementation(async () => new Response('<title>X</title>', {
      status: 200,
      headers: { 'content-type': 'application/xhtml+xml' },
    }))
    expect((await preview(PAGE)).body.title).toBe('X')
  })

  it('answers 200 with an empty preview when the host cannot be reached', async () => {
    fetchMock.mockImplementation(async () => { throw new Error('ENOTFOUND') })
    const res = await preview(PAGE)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual(EMPTY)
  })

  it('reads at most ~300 KB of the page and then cancels the stream', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(64 * 1024))
    let pulled = 0
    let cancelled = false
    const body = new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode('<title>Huge</title>')) },
      pull(controller) { pulled++; controller.enqueue(chunk) },
      cancel() { cancelled = true },
    })
    fetchMock.mockImplementation(async () => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }))
    const res = await preview(PAGE)
    expect(res.statusCode).toBe(200)
    expect(res.body.title).toBe('Huge')
    expect(cancelled).toBe(true)
    // 300 KB is five 64 KB chunks past the first; an unbounded read would never stop.
    expect(pulled).toBeLessThanOrEqual(6)
  })

  it('gives up after 6 seconds and answers with an empty preview', async () => {
    vi.useFakeTimers()
    try {
      fetchMock.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }))
      const pending = preview(PAGE)
      await vi.advanceTimersByTimeAsync(5999)
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      const res = await pending
      expect(res.statusCode).toBe(200)
      expect(res.body).toEqual(EMPTY)
    } finally {
      vi.useRealTimers()
    }
  })

  describe('redirects and DNS', () => {
    const redirect = (location, status = 302) => new Response(null, { status, headers: { location } })

    it('refuses a public name that resolves to a private address, without fetching', async () => {
      dnsMock.lookup = vi.fn(async () => [{ address: '127.0.0.1', family: 4 }])
      const res = await preview(PAGE)
      expect(res.statusCode).toBe(200)
      expect(res.body.title).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('refuses when any one of several answers is private', async () => {
      dnsMock.lookup = vi.fn(async () => [
        { address: '93.184.215.14', family: 4 },
        { address: 'fd00::1', family: 6 },
      ])
      await preview(PAGE)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('treats a DNS failure as an empty preview', async () => {
      dnsMock.lookup = vi.fn(async () => { throw new Error('ENOTFOUND') })
      const res = await preview(PAGE)
      expect(res.statusCode).toBe(200)
      expect(res.body.title).toBeNull()
    })

    it('follows a redirect to a public page and parses that page', async () => {
      fetchMock
        .mockImplementationOnce(async () => redirect('https://www.example.org/real'))
        .mockImplementationOnce(async () => html('<title>Real</title><link rel="icon" href="/i.png">'))
      const res = await preview('https://share.example.com/x')
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(String(fetchMock.mock.calls[1][0])).toBe('https://www.example.org/real')
      expect(res.body.title).toBe('Real')
      expect(res.body.url).toBe('https://share.example.com/x')
      expect(res.body.finalUrl).toBe('https://www.example.org/real')
      expect(res.body.favicon).toBe('https://www.example.org/i.png')
    })

    it.each([
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
      'http://[::ffff:10.0.0.1]/',
      'http://localhost:3000/',
      'file:///etc/passwd',
      'https://user:pass@example.org/',
    ])('never follows a redirect to %s', async (location) => {
      fetchMock.mockImplementationOnce(async () => redirect(location))
      const res = await preview(PAGE)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(res.statusCode).toBe(200)
      expect(res.body.title).toBeNull()
    })

    it('re-resolves every hop, so a redirect to a name pointing inside is refused', async () => {
      dnsMock.lookup = vi.fn(async (host) => [{ address: host === 'evil.example' ? '10.1.2.3' : '93.184.215.14', family: 4 }])
      fetchMock.mockImplementationOnce(async () => redirect('https://evil.example/'))
      const res = await preview(PAGE)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(res.body.title).toBeNull()
    })

    it('gives up after five redirects', async () => {
      fetchMock.mockImplementation(async () => redirect('https://example.com/loop'))
      const res = await preview(PAGE)
      expect(fetchMock).toHaveBeenCalledTimes(6)
      expect(res.body.title).toBeNull()
    })

    it('marks the answer privately cacheable', async () => {
      fetchMock.mockImplementation(async () => html('<title>T</title>'))
      const res = await preview(PAGE)
      expect(res.headers['Cache-Control']).toBe('private, max-age=86400')
    })
  })
})
