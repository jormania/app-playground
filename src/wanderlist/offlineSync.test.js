// The outbox's failure paths: what is kept, what is retried, what waits for you, and
// what this device's storage can and can't promise. Node environment, the same in-memory
// localStorage + settable navigator.onLine harness as offlineClient.test.js.
import { test, expect, describe, beforeEach, vi } from 'vitest'
import { createOfflineClient, classifyError, isTransient, backoffMs, OfflineStorageError } from './offlineClient.js'

const store = new Map()
let failWrites = false
const memoryStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (failWrites) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e }
    store.set(k, String(v))
  },
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
globalThis.localStorage = memoryStorage
let online = true
Object.defineProperty(globalThis, 'navigator', { value: { get onLine() { return online } }, configurable: true })

const netErr = () => new TypeError('Failed to fetch')
const httpErr = (status, message = `HTTP ${status}`) => Object.assign(new Error(message), { status })
const outbox = () => JSON.parse(store.get('wanderlist_outbox:db') || '[]')
const cache = () => JSON.parse(store.get('wanderlist_cache:db') || '[]')

function makeInner(over = {}) {
  return {
    listEntries: vi.fn(async () => []),
    createEntry: vi.fn(async (e) => ({ ...e, id: `srv-${e.name}` })),
    updateEntry: vi.fn(async (id, e) => ({ ...e, id })),
    archiveEntry: vi.fn(async () => {}),
    findCreated: vi.fn(async () => null),
    ...over,
  }
}

let clock = 1_000_000
const now = () => clock
const client = (inner) => createOfflineClient(inner, { databaseId: 'db', now })

beforeEach(() => { store.clear(); failWrites = false; online = true; clock = 1_000_000 })

describe('classifyError', () => {
  test('separates the network from what a retry can and cannot fix', () => {
    expect(classifyError(netErr())).toBe('network')
    expect(classifyError(new Error('NetworkError when attempting to fetch resource.'))).toBe('network')
    expect(classifyError(httpErr(503))).toBe('server')
    expect(classifyError(httpErr(429))).toBe('rateLimited')
    expect(classifyError(httpErr(401))).toBe('auth')
    expect(classifyError(httpErr(404))).toBe('permission')
    expect(classifyError(httpErr(403))).toBe('permission')
    expect(classifyError(httpErr(400, 'Tags is not a property'))).toBe('validation')
    expect(classifyError(new OfflineStorageError())).toBe('storage')
    expect(['network', 'server', 'rateLimited'].every(isTransient)).toBe(true)
    expect(['auth', 'permission', 'validation', 'storage'].some(isTransient)).toBe(false)
  })

  test('backoff grows and is capped', () => {
    expect(backoffMs(1)).toBe(15_000)
    expect(backoffMs(3)).toBe(60_000)
    expect(backoffMs(20)).toBe(600_000)
  })
})

describe('network failures keep everything', () => {
  test('a failed read serves the cache with queued changes laid over it', async () => {
    const inner = makeInner({ listEntries: vi.fn().mockResolvedValueOnce([{ id: 'a', name: 'cached' }]).mockRejectedValue(netErr()) })
    const c = client(inner)
    await c.listEntries()
    online = false
    await c.updateEntry('a', { id: 'a', name: 'cached', attended: true }, ['attended'])
    const list = await c.listEntries()
    expect(list).toEqual([{ id: 'a', name: 'cached', attended: true, pending: true }])
    expect(c.offline).toBe(true)
  })

  test('a create whose request failed in flight is queued as possibly-landed', async () => {
    const inner = makeInner({ createEntry: vi.fn().mockRejectedValueOnce(netErr()) })
    const c = client(inner)
    const saved = await c.createEntry({ name: 'Concert' })
    expect(saved.pending).toBe(true)
    expect(outbox()[0]).toMatchObject({ kind: 'create', ambiguous: true, firstAttemptAt: clock })
  })

  test('…and is not created twice when Notion did get it', async () => {
    const landed = { id: 'srv-1', name: 'Concert' }
    const inner = makeInner({
      createEntry: vi.fn().mockRejectedValueOnce(netErr()),
      findCreated: vi.fn(async () => landed),
    })
    const c = client(inner)
    const pending = await c.createEntry({ name: 'Concert' })
    const r = await c.sync({ force: true })
    expect(inner.createEntry).toHaveBeenCalledTimes(1) // only the original attempt
    expect(inner.findCreated).toHaveBeenCalledWith({ name: 'Concert' }, 1_000_000)
    expect(r).toMatchObject({ synced: 1, remaining: 0 })
    expect(r.created[pending.id]).toBe('srv-1')
    expect(cache()).toEqual([landed])
  })

  test('a create queued while offline (never sent) is replayed without a lookup', async () => {
    online = false
    const inner = makeInner()
    const c = client(inner)
    await c.createEntry({ name: 'Idea' })
    online = true
    await c.sync()
    expect(inner.findCreated).not.toHaveBeenCalled()
    expect(inner.createEntry).toHaveBeenCalledTimes(1)
  })

  test('an update that fails on the network is queued with its field list', async () => {
    const inner = makeInner({ updateEntry: vi.fn().mockRejectedValueOnce(netErr()) })
    const c = client(inner)
    const r = await c.updateEntry('a', { id: 'a', going: true }, ['going'])
    expect(r.pending).toBe(true)
    expect(outbox()[0]).toMatchObject({ kind: 'update', id: 'a', fields: ['going'] })
  })
})

describe('sync works op by op', () => {
  test('an interruption keeps the failed op and the rest; the ones done are gone for good', async () => {
    online = false
    const inner = makeInner()
    const c = client(inner)
    await c.updateEntry('a', { id: 'a', attended: true }, ['attended'])
    await c.updateEntry('b', { id: 'b', going: true }, ['going'])
    await c.createEntry({ name: 'third' })
    online = true
    inner.updateEntry.mockResolvedValueOnce({ id: 'a', attended: true }).mockRejectedValueOnce(netErr())
    const r = await c.sync()
    expect(r).toMatchObject({ synced: 1, failed: 1, remaining: 2 })
    expect(r.error.kind).toBe('network')
    expect(outbox().map(o => o.id ?? o.entry.name)).toEqual(['b', 'third'])
    expect(outbox()[0]).toMatchObject({ attempts: 1, nextRetryAt: clock + 15_000 })
    expect(inner.createEntry).not.toHaveBeenCalled() // stopped: the connection is gone

    // An automatic sync inside the backoff window leaves 'b' alone (the independent
    // create behind it still goes)…
    inner.updateEntry.mockClear()
    await c.sync()
    expect(inner.updateEntry).not.toHaveBeenCalled()
    expect(outbox().map(o => o.id)).toEqual(['b'])
    // …reconnecting (force) retries it straight away.
    const r2 = await c.sync({ force: true })
    expect(r2).toMatchObject({ synced: 1, remaining: 0 })
    expect(inner.updateEntry).toHaveBeenCalledTimes(1) // 'a' is never replayed
    expect(inner.updateEntry.mock.calls[0][0]).toBe('b')
  })

  test('the backoff expires on its own', async () => {
    const inner = makeInner({ updateEntry: vi.fn().mockRejectedValueOnce(httpErr(502)) })
    const c = client(inner)
    online = false
    await c.updateEntry('a', { id: 'a', going: true }, ['going'])
    online = true
    expect((await c.sync()).error.kind).toBe('server')
    clock += 16_000
    expect((await c.sync()).synced).toBe(1)
  })

  test('a permanent error parks that op, keeps it, and the others still sync', async () => {
    online = false
    const inner = makeInner()
    const c = client(inner)
    await c.updateEntry('gone', { id: 'gone', attended: true }, ['attended'])
    await c.updateEntry('b', { id: 'b', going: true }, ['going'])
    online = true
    inner.updateEntry.mockRejectedValueOnce(httpErr(404, 'Could not find page'))
    const r = await c.sync()
    expect(r).toMatchObject({ synced: 1, blocked: 1, remaining: 1 })
    expect(r.error.kind).toBe('permission')
    expect(r.error.message).toMatch(/Could not find page/)
    const s = c.status()
    expect(s).toMatchObject({ pending: 1, blocked: 1 })
    expect(s.blockedOps[0]).toMatchObject({ kind: 'update', id: 'gone' })

    // Not retried automatically, not even when reconnecting…
    inner.updateEntry.mockClear()
    await c.sync({ force: true })
    expect(inner.updateEntry).not.toHaveBeenCalled()
    // …only when you ask (Retry), and it syncs once the cause is fixed.
    const r2 = await c.sync({ force: true, includeBlocked: true })
    expect(r2.synced).toBe(1)
    expect(c.hasPending()).toBe(false)
  })

  test('a blocked change is shown as unsynced with its reason, and can be discarded', async () => {
    online = false
    const inner = makeInner({ listEntries: vi.fn(async () => [{ id: 'x', name: 'X' }]) })
    const c = client(inner)
    await c.updateEntry('x', { id: 'x', name: 'X', going: true }, ['going'])
    online = true
    inner.updateEntry.mockRejectedValueOnce(httpErr(400, 'bad value'))
    await c.sync()
    const [row] = await c.listEntries()
    expect(row).toMatchObject({ pending: true, going: true })
    expect(row.syncError).toMatch(/rejected/)
    c.discardOp(c.status().blockedOps[0].tempId)
    expect(c.hasPending()).toBe(false)
  })

  test('editing a blocked change clears the block so it is tried again', async () => {
    online = false
    const c = client(makeInner())
    await c.createEntry({ name: 'x' })
    const [op] = outbox()
    store.set('wanderlist_outbox:db', JSON.stringify([{ ...op, blocked: true, lastError: { kind: 'validation', message: 'no' } }]))
    await c.updateEntry(op.tempId, { id: op.tempId, name: 'fixed' })
    expect(outbox()[0]).toMatchObject({ blocked: false, entry: { name: 'fixed' } })
    expect(outbox()[0].entry.id).toBeUndefined() // the temp id never goes to Notion
  })

  test('two syncs at once share one run', async () => {
    online = false
    let release
    const inner = makeInner({ updateEntry: vi.fn(() => new Promise((r) => { release = () => r({ id: 'a' }) })) })
    const c = client(inner)
    await c.updateEntry('a', { id: 'a', going: true }, ['going'])
    online = true
    const p1 = c.sync()
    const p2 = client(inner).sync({ force: true })
    await Promise.resolve()
    release()
    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBe(r2)
    expect(inner.updateEntry).toHaveBeenCalledTimes(1)
  })
})

describe('other writers (Radar-B, Claude)', () => {
  test('a queued quick edit lays only its own fields over the fresh row', async () => {
    const inner = makeInner({ listEntries: vi.fn().mockResolvedValueOnce([{ id: 'a', name: 'Old name', place: 'Old place', attended: false }]) })
    const c = client(inner)
    await c.listEntries()
    online = false
    await c.updateEntry('a', { id: 'a', name: 'Old name', place: 'Old place', attended: true }, ['attended'])
    online = true
    // Meanwhile Radar-B renamed it and set a place; our sync is held off (rate limit).
    inner.listEntries.mockResolvedValue([{ id: 'a', name: 'New name', place: 'Control Club', attended: false }])
    inner.updateEntry.mockRejectedValueOnce(httpErr(429))
    await c.sync()
    const [row] = await c.listEntries()
    expect(row).toMatchObject({ name: 'New name', place: 'Control Club', attended: true, pending: true })
  })
})

describe('this device’s storage', () => {
  test('a change that cannot be stored is NOT reported as saved', async () => {
    online = false
    const c = client(makeInner())
    failWrites = true
    await expect(c.createEntry({ name: 'x' })).rejects.toBeInstanceOf(OfflineStorageError)
    await expect(c.updateEntry('a', { id: 'a', going: true }, ['going'])).rejects.toThrow(/NOT saved/)
    expect(c.status().storageProblem).toBe('outbox')
  })

  test('a corrupted outbox is backed up, never overwritten, and new changes still queue', async () => {
    store.set('wanderlist_outbox:db', '[{"kind":"create", broken')
    online = false
    const c = client(makeInner())
    expect(c.status()).toMatchObject({ pending: 0, storageProblem: 'corrupt' })
    await c.createEntry({ name: 'after' })
    expect(store.get('wanderlist_outbox_corrupt:db')).toBe('[{"kind":"create", broken')
    expect(outbox().map(o => o.entry.name)).toEqual(['after'])
  })

  test('a corrupted cache reads as empty rather than crashing', async () => {
    store.set('wanderlist_cache:db', '{not json')
    online = false
    const c = client(makeInner({ listEntries: vi.fn().mockRejectedValue(netErr()) }))
    expect(await c.listEntries()).toEqual([])
  })

  test('no localStorage at all: reads degrade, writes refuse honestly', async () => {
    const saved = globalThis.localStorage
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('SecurityError') }, configurable: true })
    try {
      online = false
      const c = client(makeInner({ listEntries: vi.fn().mockRejectedValue(netErr()) }))
      expect(await c.listEntries()).toEqual([])
      await expect(c.createEntry({ name: 'x' })).rejects.toBeInstanceOf(OfflineStorageError)
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: saved, configurable: true, writable: true })
    }
  })

  test('a cache write that fails after a successful save is reported but not fatal', async () => {
    const inner = makeInner()
    const c = client(inner)
    failWrites = true
    const saved = await c.updateEntry('a', { id: 'a', going: true }, ['going'])
    expect(saved).toEqual({ id: 'a', going: true }) // Notion has it; that's what counts
    expect(c.status().storageProblem).toBe('cache')
  })
})

describe('deletes and the cache', () => {
  test('deleting a pending create that may have landed checks Notion first', async () => {
    const landed = { id: 'srv-9', name: 'Twice?' }
    const inner = makeInner({ createEntry: vi.fn().mockRejectedValueOnce(netErr()), findCreated: vi.fn(async () => landed) })
    const c = client(inner)
    const pending = await c.createEntry({ name: 'Twice?' })
    await c.archiveEntry(pending.id)
    expect(inner.archiveEntry).toHaveBeenCalledWith('srv-9')
    expect(c.hasPending()).toBe(false)
  })

  test('…and refuses offline, since the row might exist', async () => {
    const inner = makeInner({ createEntry: vi.fn().mockRejectedValueOnce(netErr()) })
    const c = client(inner)
    const pending = await c.createEntry({ name: 'Twice?' })
    online = false
    await expect(c.archiveEntry(pending.id)).rejects.toThrow(/connection/)
    expect(c.hasPending()).toBe(true)
  })

  test('a synced create and update land in the cache, so they are there offline', async () => {
    online = false
    const inner = makeInner({ listEntries: vi.fn().mockRejectedValue(netErr()) })
    const c = client(inner)
    store.set('wanderlist_cache:db', JSON.stringify([{ id: 'a', name: 'A', going: false }]))
    await c.createEntry({ name: 'B' })
    await c.updateEntry('a', { id: 'a', name: 'A', going: true }, ['going'])
    online = true
    await c.sync()
    expect(cache()).toEqual([{ name: 'B', id: 'srv-B' }, { id: 'a', name: 'A', going: true }])
    online = false
    expect((await c.listEntries()).every(e => !e.pending)).toBe(true)
  })
})

describe('an item changed again while it is being sent', () => {
  // Holds a call open until the test lets it go.
  const held = () => { let go; const gate = new Promise((r) => { go = r }); return { gate, go: () => go() } }

  test('an update made meanwhile goes out too', async () => {
    online = false
    const { gate, go } = held()
    const inner = makeInner({ updateEntry: vi.fn(async (id, e) => { await gate; return { ...e, id } }) })
    const c = client(inner)
    await c.updateEntry('a', { id: 'a', name: 'A', going: true }, ['going'])
    online = true
    const run = c.sync()
    await Promise.resolve()
    await c.updateEntry('a', { id: 'a', name: 'A', going: true, attended: true }, ['attended'])
    go()
    expect(await run).toMatchObject({ remaining: 0 })
    expect(inner.updateEntry).toHaveBeenCalledTimes(2)
    expect(inner.updateEntry.mock.calls[1]).toEqual(['a', { id: 'a', name: 'A', going: true, attended: true }, ['going', 'attended']])
  })

  test('a new item edited meanwhile is updated once it exists', async () => {
    online = false
    const { gate, go } = held()
    const inner = makeInner({ createEntry: vi.fn(async (e) => { await gate; return { ...e, id: 'srv' } }) })
    const c = client(inner)
    const p = await c.createEntry({ name: 'New' })
    online = true
    const run = c.sync()
    await Promise.resolve()
    await c.updateEntry(p.id, { id: p.id, name: 'Newer' })
    go()
    await run
    expect(inner.createEntry).toHaveBeenCalledTimes(1)
    expect(inner.updateEntry).toHaveBeenCalledWith('srv', { name: 'Newer' })
    expect(outbox()).toEqual([])
  })

  test('a create whose answer was lost keeps the edit made after it, renamed or not', async () => {
    const inner = makeInner({ createEntry: vi.fn().mockRejectedValueOnce(netErr()), findCreated: vi.fn(async () => ({ id: 'srv', name: 'Old' })) })
    const c = client(inner)
    const p = await c.createEntry({ name: 'Old' })
    online = false
    await c.updateEntry(p.id, { id: p.id, name: 'Renamed' })
    online = true
    await c.sync({ force: true })
    expect(inner.findCreated.mock.calls[0][0].name).toBe('Old')
    expect(inner.createEntry).toHaveBeenCalledTimes(1)
    expect(inner.updateEntry).toHaveBeenCalledWith('srv', { name: 'Renamed' })
  })

  test('a new item deleted meanwhile does not come back', async () => {
    online = false
    const { gate, go } = held()
    const inner = makeInner({ createEntry: vi.fn(async (e) => { await gate; return { ...e, id: 'srv' } }) })
    const c = client(inner)
    const p = await c.createEntry({ name: 'Gone' })
    online = true
    const run = c.sync()
    await Promise.resolve()
    await c.archiveEntry(p.id)
    go()
    await run
    expect(inner.archiveEntry).toHaveBeenCalledWith('srv')
    expect(cache()).toEqual([])
  })
})
