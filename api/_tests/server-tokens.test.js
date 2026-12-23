import { afterEach, expect, it, vi } from 'vitest'
import handler from '../notion.js'

const DB = 'd'.repeat(32)
let ip = 0
async function ask({ token = 'ntn_all', origin, mode = 'server-tokens' } = {}) {
  const out = { headers: {} }
  const res = { status: (c) => { out.status = c; return res }, json: (b) => { out.body = b; return res }, setHeader: (k, v) => { out.headers[k] = v } }
  await handler({ method: 'GET', query: { mode }, headers: { 'x-forwarded-for': `10.9.0.${++ip}`, ...(token ? { 'x-notion-token': token } : {}), ...(origin ? { origin } : {}) } }, res)
  return out
}
const env = (vars) => { for (const [k, v] of Object.entries({ WANDERLIST_NOTION_TOKEN: '', WANDERLIST_DB_ID: DB, CLICKDECK_NOTION_TOKEN: '', CLICKDECK_DB_ID: DB, MARQUEE_NOTION_TOKEN: '', MARQUEE_VENUES_DB_ID: '', ...vars })) vi.stubEnv(k, v) }
const answers = (byToken) => {
  const fetch = vi.fn(async (_url, { headers }) => {
    const status = byToken[headers.Authorization.replace('Bearer ', '')]
    if (!status) throw new Error('down')
    return new Response('{}', { status })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

it('says of each job whether its token works, and whether it is the caller’s', async () => {
  env({ WANDERLIST_NOTION_TOKEN: 'ntn_all', CLICKDECK_NOTION_TOKEN: 'ntn_old' })
  answers({ ntn_all: 200, ntn_old: 200 })
  const { status, body, headers } = await ask()
  expect([status, headers['Cache-Control']]).toEqual([200, 'no-store'])
  expect(body.jobs).toEqual([
    { id: 'wanderlist', state: 'ok', same: true },
    { id: 'click-deck', state: 'ok', same: false },
    { id: 'marquee', state: 'missing', same: false },
  ])
})

it('tells a refused token from one that can’t open the database, and from Notion being down', async () => {
  env({ WANDERLIST_NOTION_TOKEN: 'ntn_gone', CLICKDECK_NOTION_TOKEN: 'ntn_shut', MARQUEE_NOTION_TOKEN: 'ntn_down' })
  const fetch = answers({ ntn_gone: 401, ntn_shut: 404 })
  const { body } = await ask()
  expect(body.jobs.map((j) => j.state)).toEqual(['refused', 'closed', 'unknown'])
  // Marquee's database is built in, and nothing is written anywhere.
  expect(fetch.mock.calls[2][0]).toContain('7c2ed57e41b74660868f014e9965ff19')
  expect(fetch.mock.calls.every(([, o]) => !o.method)).toBe(true)
  // Never a token or a database id.
  expect(JSON.stringify(body)).not.toMatch(/ntn_|d{8}/)
})

it('answers only our own pages, with a token, and no other GET', async () => {
  env({ WANDERLIST_NOTION_TOKEN: 'ntn_all' })
  const fetch = answers({ ntn_all: 200 })
  expect((await ask({ origin: 'https://evil.example' })).status).toBe(403)
  expect((await ask({ token: '' })).status).toBe(401)
  expect((await ask({ mode: 'other' })).status).toBe(405)
  expect(fetch).not.toHaveBeenCalled()
})
