// Click Deck's HowLongToBeat search used to be its own function,
// api/clickdeck-hltb.js. It moved into api/steam-search.js as `mode=hltb` so
// The Long Listen could have the slot (Vercel Hobby caps a deployment at twelve).
// These pin that the move kept the behaviour: the two-step handshake (and,
// since 2026-12, finding the search path when HLTB renames it), the
// comp_plus → comp_main fallback, the 400 on a missing term, and a failed
// scrape coming back as a 502 with a message rather than a throw.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import handler from '../steam-search.js'
import { extractSearchPath, readInit } from '../_lib/clickdeckHltb.js'

function makeRes() {
  const res = { statusCode: null, body: null }
  res.status = (code) => { res.statusCode = code; return res }
  res.json = (obj) => { res.body = obj; return res }
  res.send = (text) => { res.body = text; return res }
  res.setHeader = () => res
  return res
}

function call(query) {
  const res = makeRes()
  return handler({ method: 'GET', query, headers: {}, socket: {} }, res).then(() => res)
}

afterEach(() => vi.unstubAllGlobals())

describe('steam-search mode=hltb', () => {
  const HITS = { data: [
    { game_id: 1, game_name: 'Obra Dinn', comp_plus: 36000, comp_main: 30000 },
    { game_id: 2, game_name: 'Among Graves', comp_plus: 0, comp_main: 7200 },
    { game_id: 3, game_name: 'Nothing', comp_plus: 0, comp_main: 0 },
  ] }

  // routes: { [pathname]: Response factory }; anything else 404s.
  function hltb(routes) {
    return vi.fn(async (url, init) => {
      const u = new URL(url)
      const route = routes[u.pathname]
      return route ? route(init) : new Response('nope', { status: 404 })
    })
  }

  it('runs the handshake and reduces hits to hours, falling back to comp_main', async () => {
    const fetchMock = hltb({
      '/api/s/init': () => new Response(JSON.stringify({ token: 't', hpKey: 'hk', hpVal: 'hv' })),
      '/api/s': (init) => {
        const body = JSON.parse(init.body)
        expect(body.hk).toBe('hv')
        expect(init.headers['x-auth-token']).toBe('t')
        return new Response(JSON.stringify(HITS))
      },
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = await call({ mode: 'hltb', term: 'obra dinn' })
    expect(res.statusCode).toBe(200)
    expect(res.body.items).toEqual([
      { id: 1, name: 'Obra Dinn', hours: 10 },
      { id: 2, name: 'Among Graves', hours: 2 },
    ])
  })

  it('falls back to an older known path when the newest one is gone', async () => {
    vi.stubGlobal('fetch', hltb({
      '/api/bleed/init': () => new Response(JSON.stringify({ token: 't', hpKey: 'hk', hpVal: 'hv' })),
      '/api/bleed': () => new Response(JSON.stringify(HITS)),
    }))
    const res = await call({ mode: 'hltb', term: 'obra dinn' })
    expect(res.statusCode).toBe(200)
    expect(res.body.items).toHaveLength(2)
  })

  it('reads a renamed search path out of the site bundle', () => {
    const chunk = 'x=async()=>{await fetch("/api/finder/v2",{method:"POST",headers:h,body:b})}'
    expect(extractSearchPath(chunk)).toBe('/api/finder/v2')
    expect(extractSearchPath("fetch('/api/s/', { method: 'POST', body })")).toBe('/api/s')
    expect(extractSearchPath('nothing here')).toBeNull()
  })

  it('accepts renamed key/value fields in the init response', () => {
    expect(readInit({ token: 't', hpKey: 'a', hpVal: 'b' })).toEqual({ token: 't', hpKey: 'a', hpVal: 'b' })
    expect(readInit({ token: 't', authKey: 'a', authVal: 'b' })).toEqual({ token: 't', hpKey: 'a', hpVal: 'b' })
    expect(readInit({ hpKey: 'a' })).toBeNull()
  })

  it('wants a term', async () => {
    const res = await call({ mode: 'hltb' })
    expect(res.statusCode).toBe(400)
  })

  it('turns a broken scrape into a 502 with a message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })))
    const res = await call({ mode: 'hltb', term: 'x' })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toMatch(/HowLongToBeat/)
  })

  it('keeps the old URL working through a rewrite', () => {
    const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'))
    expect(vercel.rewrites).toContainEqual({ source: '/api/clickdeck-hltb', destination: '/api/steam-search?mode=hltb' })
  })
})
