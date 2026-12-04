// The live client against a fake relay: pagination, malformed rows, and the
// per-resource connection check. No network — `fetchImpl` stands in for the
// /api/notion relay and throws the same shaped errors (status on the Error).
import { describe, test, expect } from 'vitest'
import { createNotionClient, classifyError, MAX_PAGES } from './notionClient.js'
import { fromRadarPage, fromFindingsPage } from './notion.js'

const err = (status, message = `HTTP ${status}`) => Object.assign(new Error(message), status ? { status } : {})
const row = (id, name, extra = {}) => ({ id, properties: { Name: { title: [{ plain_text: name }] }, ...extra } })

/** A relay that answers by path; `routes[path]` is a function of the request. */
function relay(routes) {
  const calls = []
  const fetchImpl = async (_token, path, method, body) => {
    calls.push({ path, method, body })
    const key = Object.keys(routes).find((k) => path.startsWith(k))
    if (!key) throw err(404)
    return routes[key]({ path, method, body })
  }
  return { fetchImpl, calls }
}

describe('reading every page of a query', () => {
  test('follows next_cursor until has_more is false', async () => {
    const pages = {
      undefined: { results: [row('a', 'A'), row('b', 'B')], has_more: true, next_cursor: 'c1' },
      c1: { results: [row('c', 'C')], has_more: true, next_cursor: 'c2' },
      c2: { results: [row('d', 'D')], has_more: false, next_cursor: null },
    }
    const { fetchImpl, calls } = relay({ 'databases/R/query': ({ body }) => pages[body.start_cursor] })
    const events = await createNotionClient('t', { radarDatabaseId: 'R', fetchImpl }).listEvents()
    expect(events.map((e) => e.name)).toEqual(['A', 'B', 'C', 'D'])
    expect(calls.map((c) => c.body.start_cursor)).toEqual([undefined, 'c1', 'c2'])
  })

  test('stops on a repeated cursor, or has_more without one, instead of looping', async () => {
    const { fetchImpl, calls } = relay({ 'databases/R/query': () => ({ results: [row('a', 'A')], has_more: true, next_cursor: 'same' }) })
    await createNotionClient('t', { radarDatabaseId: 'R', fetchImpl }).listEvents()
    expect(calls.length).toBe(2) // first page, then 'same' once — never a third time
    const noCursor = relay({ 'databases/R/query': () => ({ results: [], has_more: true }) })
    await createNotionClient('t', { radarDatabaseId: 'R', fetchImpl: noCursor.fetchImpl }).listEvents()
    expect(noCursor.calls.length).toBe(1)
    expect(MAX_PAGES).toBeGreaterThan(10)
  })

  test('a failed page fails the read — half a table is never passed off as all of it', async () => {
    let n = 0
    const { fetchImpl } = relay({ 'databases/R/query': () => { if (n++) throw err(502); return { results: [row('a', 'A')], has_more: true, next_cursor: 'c1' } } })
    await expect(createNotionClient('t', { radarDatabaseId: 'R', fetchImpl }).listEvents()).rejects.toThrow('HTTP 502')
  })

  test('a missing results array reads as no rows', async () => {
    const { fetchImpl } = relay({ 'databases/R/query': () => ({}) })
    expect(await createNotionClient('t', { radarDatabaseId: 'R', fetchImpl }).listEvents()).toEqual([])
  })
})

describe('malformed rows', () => {
  test('a property of the wrong shape degrades to "no value", never a throw', () => {
    const e = fromRadarPage({
      id: 'x',
      properties: {
        Name: { title: [{ plain_text: 'Concert' }, { nope: 1 }, null] },
        Signals: { multi_select: [{ name: 'Free' }, {}, { name: null }, null, { name: '  ' }] },
        Area: { select: {} },
        Category: { rich_text: [{ plain_text: 'muzică' }] }, // column retyped by hand
        Cost: { number: Number.NaN },
        When: { date: { start: 'next friday', end: 42 } },
        Link: { url: 17 },
        Image: { files: 'nope' },
        Sources: { rich_text: 'not an array' },
        Checked: { date: null },
      },
    })
    expect(e.name).toBe('Concert')
    expect(e.signals).toEqual(['free'])
    expect(e.area).toBeNull()
    expect(e.category).toBeNull()
    expect(e.cost).toBeNull()
    expect(e.start).toBeNull()
    expect(e.end).toBeNull()
    expect(e.link).toBeNull()
    expect(e.image).toBeNull()
    expect(e.sources).toEqual([])
  })

  test('a Findings row with missing optional fields still maps', () => {
    const e = fromFindingsPage({ id: 'f', properties: { Name: { title: [{ plain_text: 'Expo' }] }, Tags: { multi_select: [{ id: 'no-name' }] } } })
    expect(e.name).toBe('Expo')
    expect(e.saved).toBe(true)
    expect(e.signals).toEqual([])
    expect(e.start).toBeNull()
  })

  test('a row the mapper cannot read is skipped, and its neighbours survive', async () => {
    const bad = { id: 'bad', get properties() { throw new Error('corrupt') } }
    const { fetchImpl } = relay({ 'databases/R/query': () => ({ results: [row('a', 'A'), bad, row('c', 'C')], has_more: false }) })
    const events = await createNotionClient('t', { radarDatabaseId: 'R', fetchImpl }).listEvents()
    expect(events.map((e) => e.name)).toEqual(['A', 'C'])
    expect(events.skipped).toBe(1)
  })
})

describe('classifyError', () => {
  test('names what to fix from the status the relay passes through', () => {
    expect(classifyError(err(401))).toBe('unauthorized')
    expect(classifyError(err(403))).toBe('forbidden')
    expect(classifyError(err(404))).toBe('notShared')
    expect(classifyError(err(400))).toBe('invalid')
    expect(classifyError(err(429))).toBe('rateLimited')
    expect(classifyError(err(503))).toBe('server')
    expect(classifyError(new TypeError('Failed to fetch'))).toBe('network')
  })
})

describe('diagnose: each resource on its own', () => {
  const ids = { radarDatabaseId: 'R', findingsDatabaseId: 'F', suggestedPageId: 'S' }
  const ok = {
    'users/me': () => ({ bot: { workspace_name: 'Acasă' } }),
    'databases/R/query': () => ({ results: [row('a', 'A')] }),
    'databases/F/query': () => ({ results: [] }),
    'blocks/S/children': () => ({ results: [{ id: 'b' }] }),
  }
  const byResource = (r) => Object.fromEntries(r.checks.map((c) => [c.resource, c]))

  test('all four answer: ok, and an empty database is said to be empty', async () => {
    const { fetchImpl, calls } = relay(ok)
    const r = await createNotionClient('t', { ...ids, fetchImpl }).diagnose()
    expect(r.ok).toBe(true)
    expect(r.usable).toBe(true)
    const c = byResource(r)
    expect(c.auth).toMatchObject({ ok: true, name: 'Acasă' })
    expect(c.radar).toMatchObject({ ok: true, empty: false })
    expect(c.findings).toMatchObject({ ok: true, empty: true })
    expect(c.suggested).toMatchObject({ ok: true })
    // Read-only, one row each.
    expect(calls.every((x) => x.method === 'GET' || (x.method === 'POST' && x.body.page_size === 1))).toBe(true)
    expect(calls.some((x) => x.method === 'PATCH')).toBe(false)
  })

  test('a Radar database not shared with the integration is named as such; the rest still pass', async () => {
    const { fetchImpl } = relay({ ...ok, 'databases/R/query': () => { throw err(404, 'Could not find database') } })
    const r = await createNotionClient('t', { ...ids, fetchImpl }).diagnose()
    const c = byResource(r)
    expect(c.radar).toMatchObject({ ok: false, kind: 'notShared', status: 404 })
    expect(c.findings.ok).toBe(true)
    expect(c.suggested.ok).toBe(true)
    expect(r.ok).toBe(false)
    expect(r.usable).toBe(true) // Radar is optional: the app runs on Findings + Suggested
  })

  test('a Findings failure makes it unusable; a Suggested one only partial', async () => {
    const f = relay({ ...ok, 'databases/F/query': () => { throw err(400, 'is a page, not a database') } })
    const r1 = await createNotionClient('t', { ...ids, fetchImpl: f.fetchImpl }).diagnose()
    expect(byResource(r1).findings.kind).toBe('invalid')
    expect(r1.usable).toBe(false)
    const s = relay({ ...ok, 'blocks/S/children': () => { throw err(403) } })
    const r2 = await createNotionClient('t', { ...ids, fetchImpl: s.fetchImpl }).diagnose()
    expect(byResource(r2).suggested.kind).toBe('forbidden')
    expect(r2.usable).toBe(true)
  })

  test('a refused token: auth fails once, and the others are skipped rather than repeating the 401', async () => {
    const { fetchImpl, calls } = relay({ 'users/me': () => { throw err(401, 'API token is invalid.') } })
    const r = await createNotionClient('t', { ...ids, fetchImpl }).diagnose()
    const c = byResource(r)
    expect(c.auth).toMatchObject({ ok: false, kind: 'unauthorized' })
    expect([c.radar.kind, c.findings.kind, c.suggested.kind]).toEqual(['skipped', 'skipped', 'skipped'])
    expect(calls.length).toBe(1)
    expect(r.usable).toBe(false)
  })

  test('offline: every resource says network, none throws', async () => {
    const fetchImpl = async () => { throw new TypeError('Failed to fetch') }
    const r = await createNotionClient('t', { ...ids, fetchImpl }).diagnose()
    expect(r.checks.map((c) => c.kind)).toEqual(['network', 'network', 'network', 'network'])
  })

  test('an unset optional id is "not configured", not a failure', async () => {
    const { fetchImpl } = relay(ok)
    const r = await createNotionClient('t', { radarDatabaseId: '', findingsDatabaseId: 'F', suggestedPageId: '', fetchImpl }).diagnose()
    const c = byResource(r)
    expect(c.radar).toMatchObject({ ok: null, kind: 'notConfigured' })
    expect(c.suggested).toMatchObject({ ok: null, kind: 'notConfigured' })
    expect(r.ok).toBe(true)
  })
})
