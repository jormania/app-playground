// Click Deck's length lookup, `mode=length` on api/steam-search.js (it was its own
// function, api/clickdeck-hltb.js, until The Long Listen needed the slot). These pin
// the IGDB calls: sign in once, look up by Steam App ID, fall back to a title search,
// `normally` before `hastily`; and that a missing key and a failure both come back as
// a message, never a throw.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import handler from '../steam-search.js'
import { forgetToken } from '../_lib/clickdeckLength.js'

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

beforeEach(() => {
  forgetToken()
  vi.stubEnv('TWITCH_CLIENT_ID', 'the-id')
  vi.stubEnv('TWITCH_CLIENT_SECRET', 'the-secret')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const json = (data, status = 200) => new Response(JSON.stringify(data), { status })

// Answers per endpoint name ('token' is the Twitch sign-in); a function gets the body.
function igdb(routes) {
  const mock = vi.fn(async (url, init) => {
    const name = new URL(url).pathname.split('/').pop()
    const route = routes[name] ?? (name === 'token' ? { access_token: 'tok', expires_in: 5000 } : [])
    const answer = typeof route === 'function' ? route(init.body, init) : route
    return answer instanceof Response ? answer : json(answer)
  })
  vi.stubGlobal('fetch', mock)
  mock.names = () => mock.mock.calls.map(([url]) => new URL(url).pathname.split('/').pop())
  return mock
}

describe('steam-search mode=length', () => {
  it('finds the game by its Steam App ID, without a title search', async () => {
    const mock = igdb({
      external_games: (body) => {
        expect(body).toContain('uid = "282140"')
        expect(body).toContain('external_game_source = 1')
        return [{ id: 9, game: { id: 7, name: 'SOMA' } }]
      },
      game_time_to_beats: [{ game_id: 7, hastily: 32400, normally: 37800 }],
    })
    const res = await call({ mode: 'length', term: 'SOMA', appId: '282140' })
    expect(res.statusCode).toBe(200)
    expect(res.body.items).toEqual([{ id: 7, name: 'SOMA', hours: 10.5 }])
    expect(mock.names()).toEqual(['token', 'external_games', 'game_time_to_beats'])
  })

  it('searches by title when the App ID has no length, and drops games without a time', async () => {
    igdb({
      external_games: [{ id: 9, game: { id: 50, name: 'A Collection' } }],
      games: [{ id: 1, name: 'Obra Dinn' }, { id: 2, name: 'Among Graves' }, { id: 3, name: 'Nothing' }],
      game_time_to_beats: (body) => body.includes('(50)') ? [] : [
        { game_id: 1, hastily: 30000, normally: 36000 },
        { game_id: 2, hastily: 7200 },
      ],
    })
    const res = await call({ mode: 'length', term: 'obra', appId: '5' })
    expect(res.body.items).toEqual([
      { id: 1, name: 'Obra Dinn', hours: 10 },
      { id: 2, name: 'Among Graves', hours: 2 },
    ])
  })

  it('keeps a quote in the title from ending the search', async () => {
    const mock = igdb({})
    await call({ mode: 'length', term: 'A "B"; limit 500' })
    const body = mock.mock.calls.find(([url]) => url.endsWith('/games'))[1].body
    expect(body).toBe('search "A  B   limit 500"; fields name; limit 20;')
  })

  it('signs in once and reuses the token, never putting the secret in a URL', async () => {
    const mock = igdb({ games: [{ id: 1, name: 'X' }] })
    await call({ mode: 'length', term: 'x' })
    await call({ mode: 'length', term: 'x' })
    expect(mock.names().filter(n => n === 'token')).toHaveLength(1)
    expect(mock.mock.calls.some(([url]) => String(url).includes('the-secret'))).toBe(false)
  })

  it('signs in again when the token is refused', async () => {
    let refused = false
    const mock = igdb({
      games: () => {
        if (refused) return [{ id: 1, name: 'X' }]
        refused = true
        return json({}, 401)
      },
      game_time_to_beats: [{ game_id: 1, normally: 3600 }],
    })
    const res = await call({ mode: 'length', term: 'x' })
    expect(res.body.items).toEqual([{ id: 1, name: 'X', hours: 1 }])
    expect(mock.names().filter(n => n === 'token')).toHaveLength(2)
  })

  it('wants a term', async () => {
    expect((await call({ mode: 'length' })).statusCode).toBe(400)
  })

  it('says so when the key is not set up, and calls nobody', async () => {
    vi.stubEnv('TWITCH_CLIENT_SECRET', '')
    const mock = igdb({})
    const res = await call({ mode: 'length', term: 'x' })
    expect(res.statusCode).toBe(503)
    expect(res.body.message).toMatch(/Twitch key/)
    expect(mock).not.toHaveBeenCalled()
  })

  it('turns a failure into a 502 with a message', async () => {
    igdb({ games: () => json({}, 500) })
    const res = await call({ mode: 'length', term: 'x' })
    expect(res.statusCode).toBe(502)
    expect(res.body.message).toBe('Could not look up the length: IGDB returned 500.')
  })

  it('still answers the old mode and URL, for a cached bundle', async () => {
    igdb({ games: [{ id: 1, name: 'X' }], game_time_to_beats: [{ game_id: 1, normally: 3600 }] })
    expect((await call({ mode: 'hltb', term: 'x' })).body.items).toHaveLength(1)
    const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'))
    expect(vercel.rewrites).toContainEqual({ source: '/api/clickdeck-hltb', destination: '/api/steam-search?mode=hltb' })
  })
})
