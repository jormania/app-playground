// Every hand-written service worker, run against a pretend browser: what it answers, what it
// leaves to the network, and what it keeps. The offline half they share is
// public/shared-sw-core.js; a worker that doesn't load it still has to pass all of this.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

const PUBLIC = resolve(__dirname, '../public')
const ORIGIN = 'https://coneofcold.vercel.app'
const RETIRED = new Set(['stillflow-sw.js']) // only deletes itself: Stillflow became Mat Days
const workers = readdirSync(PUBLIC).filter((f) => /(^|-)sw\.js$/.test(f) && !RETIRED.has(f))
const settle = () => new Promise((r) => setTimeout(r, 0))

const keyOf = (req) => new URL(typeof req === 'string' ? req : req.url, ORIGIN).href

class FakeCache {
  entries = new Map()
  async match(req, { ignoreSearch } = {}) {
    const bare = (u) => u.split('?')[0]
    const want = keyOf(req)
    for (const [k, v] of this.entries) if (ignoreSearch ? bare(k) === bare(want) : k === want) return v
    return undefined
  }
  async put(req, res) { const k = keyOf(req); this.entries.delete(k); this.entries.set(k, res) }
  async add(url) { await this.put(url, answer(`precached ${url}`)) }
  async addAll(urls) { for (const u of urls) await this.add(u) }
  async keys() { return [...this.entries.keys()].map((url) => ({ url })) }
  async delete(req) { return this.entries.delete(keyOf(req)) }
}

const answer = (body, status = 200) => ({ body, status, ok: status === 200, type: 'basic', clone() { return this } })

function boot(file) {
  const listeners = {}
  const stores = new Map()
  const net = { online: true, asked: [], reply: (url) => answer(`network ${url}`) }
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn) },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    registration: {},
  }
  const caches = {
    async open(name) { if (!stores.has(name)) stores.set(name, new FakeCache()); return stores.get(name) },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
    async match(req, how) { for (const c of stores.values()) { const hit = await c.match(req, how); if (hit) return hit } return undefined },
  }
  const fetch = async (req) => {
    net.asked.push(req)
    if (!net.online) throw new Error('offline')
    return net.reply(keyOf(req))
  }
  const run = (name) => new Function('self', 'caches', 'fetch', 'importScripts', readFileSync(join(PUBLIC, name), 'utf8'))(
    self, caches, fetch, (...names) => names.forEach((n) => run(n.slice(1))),
  )
  run(file)

  const fire = async (type) => {
    const waits = []
    for (const fn of listeners[type] ?? []) fn({ waitUntil: (p) => waits.push(p) })
    await Promise.all(waits)
  }
  /** The answer to a request: undefined when the worker left it to the network. */
  const request = async (path, { method = 'GET', mode = 'cors', cache = 'default' } = {}) => {
    let given
    const req = { url: keyOf(path), method, mode, cache }
    for (const fn of listeners.fetch) fn({ request: req, respondWith: (p) => { given ??= Promise.resolve(p) }, waitUntil: () => {} })
    const res = given && await given
    await settle()
    return res
  }
  return { fire, request, stores, caches, net }
}

/** The page a worker serves, from the app that starts it. */
const REPO = resolve(__dirname, '..')
const pageOf = (worker) => {
  for (const d of readdirSync(join(REPO, 'src'))) {
    for (const main of ['main.jsx', 'main.tsx']) {
      const f = join(REPO, 'src', d, main)
      const m = existsSync(f) && readFileSync(f, 'utf8').match(/page: '([^']+)',\s*worker: '\/([^']+)'/)
      if (m && m[2] === worker) return m[1]
    }
  }
  return undefined
}

it('finds the workers it is meant to check', () => {
  expect(workers.length).toBeGreaterThan(18)
})

describe.each(workers)('%s', (file) => {
  const page = pageOf(file)
  const navigate = { mode: 'navigate' }

  it('belongs to an app', () => expect(page).toBeTruthy())

  it('deletes only its own older caches', async () => {
    const w = boot(file)
    await w.request('/assets/a.js')
    const [own] = w.stores.keys()
    const older = own.replace(/v\d+$/, 'v0')
    const others = workers.filter((f) => f !== file).map((f) => { const o = boot(f); return o.request('/assets/a.js').then(() => [...o.stores.keys()][0]) })
    const names = await Promise.all(others)
    for (const n of [older, ...names]) await w.caches.open(n)
    await w.fire('activate')
    expect([...w.stores.keys()].sort()).toEqual([own, ...names].sort())
  })

  it('serves a page from the network, and from its cache offline', async () => {
    const w = boot(file)
    expect((await w.request(page, navigate)).body).toContain('network')
    w.net.online = false
    expect((await w.request(page, navigate)).body).toContain(page)
    // Shared into, or opened from a link: the same page answers, its query still in the address.
    expect((await w.request(`${page}?text=hello`, navigate)).body).toContain(page)
  })

  it('never stores a page opened with a query, or one that failed', async () => {
    const w = boot(file)
    await w.request(`${page}?code=secret`, navigate)
    w.net.reply = () => answer('down', 500)
    await w.request(page, navigate)
    const kept = [...w.stores.values()].flatMap((c) => [...c.entries.keys()])
    expect(kept).toEqual([])
  })

  it('serves files from the cache, refreshing behind them', async () => {
    const w = boot(file)
    await w.request('/assets/a.js')
    w.net.reply = () => answer('newer')
    expect((await w.request('/assets/a.js')).body).toContain('network')
    expect((await w.request('/assets/a.js')).body).toBe('newer')
  })

  it('serves the manifest from the network, so a changed icon arrives', async () => {
    const w = boot(file)
    await w.request('/a.webmanifest')
    w.net.reply = () => answer('new icon')
    expect((await w.request('/a.webmanifest')).body).toBe('new icon')
  })

  it('leaves to the network what is not its business', async () => {
    const w = boot(file)
    expect(await w.request('/api/notion?x=1')).toBeUndefined()
    expect(await w.request('https://elsewhere.example/a.js')).toBeUndefined()
    expect(await w.request('/assets/a.js', { method: 'POST' })).toBeUndefined()
    // "A newer version is ready" asks with no-store: from the cache it would only find itself.
    expect(await w.request(page, { cache: 'no-store' })).toBeUndefined()
  })

  it('keeps a bounded cache, and lets go of the oldest first', async () => {
    const w = boot(file)
    for (let i = 0; i < 230; i++) await w.request(`/assets/${i}.js`)
    const [cache] = w.stores.values()
    expect(cache.entries.size).toBe(200)
    expect(await cache.match('/assets/0.js')).toBeUndefined()
    expect(await cache.match('/assets/229.js')).toBeTruthy()
  })
})

describe('the shared half', () => {
  it('prefers its own copy of a page to an older one in another app’s cache', async () => {
    const w = boot('loom-sw.js')
    await (await w.caches.open('tg-cache-v6')).put('/loom-react.html', answer('an old copy'))
    await w.request('/loom-react.html', { mode: 'navigate' })
    w.net.online = false
    expect((await w.request('/loom-react.html', { mode: 'navigate' })).body).toContain('network')
  })

  it('precaches the shell, and one missing file does not cost the rest', async () => {
    const w = boot('lexi5-sw.js')
    const cache = await w.caches.open('lexi5-cache-v4')
    const add = cache.add.bind(cache)
    cache.add = (url) => (url.endsWith('.svg') ? Promise.reject(new Error('404')) : add(url))
    await w.fire('install')
    w.net.online = false
    expect((await w.request('/lexi5-react.html', { mode: 'navigate' })).body).toBe('precached /lexi5-react.html')
  })

  it('says plainly that a file is missing offline, instead of answering with nothing', async () => {
    const w = boot('tempo-sw.js')
    w.net.online = false
    await expect(w.request('/assets/never-seen.js')).rejects.toThrow('offline')
  })
})

describe('share targets', () => {
  it.each([['silva-sw.js', '/silva-react.html?share-target'], ['long-listen-sw.js', '/long-listen-react.html?share-target=concert']])('%s answers its own', async (file, path) => {
    const w = boot(file)
    let answered = false
    await w.request(path, { method: 'POST' }).then(() => { answered = true }, () => { answered = true })
    expect(answered).toBe(true)
    expect(w.net.asked).toEqual([])
  })
})
