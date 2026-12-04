import { test, expect, describe, beforeEach, vi } from 'vitest'
import { createOfflineClient } from './offlineClient.js'

// Tests run in the 'node' environment (vitest.config.js) — stub a minimal in-memory
// localStorage and a settable navigator.onLine, matching the browser. (Same harness as
// Journal of Delights' offlineClient test.)
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
}
let online = true
Object.defineProperty(globalThis, 'navigator', {
  value: { get onLine() { return online } },
  configurable: true,
})
function setOnline(v) { online = v }

function makeInner() {
  return { listEntries: vi.fn(), createEntry: vi.fn(), updateEntry: vi.fn() }
}
const offlineError = () => new TypeError('Failed to fetch')

describe('createOfflineClient', () => {
  beforeEach(() => { localStorage.clear(); setOnline(true) })

  test('caches the server list on a successful read', async () => {
    const inner = makeInner()
    const server = [{ id: 'a', name: 'one', dateExpiring: '2026-07-10' }]
    inner.listEntries.mockResolvedValue(server)
    const c = createOfflineClient(inner, { databaseId: 'db' })
    expect(await c.listEntries()).toEqual(server)
    expect(c.offline).toBe(false)
  })

  test('serves cache + queued creates when offline, then syncs on reconnect', async () => {
    const inner = makeInner()
    inner.listEntries.mockResolvedValueOnce([{ id: 'a', name: 'one' }]) // seed cache
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.listEntries()

    setOnline(false)
    const created = await c.createEntry({ name: 'two' })
    expect(created.pending).toBe(true)
    expect(c.hasPending()).toBe(true)

    // Offline read overlays the queued create on the cached list.
    inner.listEntries.mockRejectedValueOnce(offlineError())
    const list = await c.listEntries()
    expect(list.map(e => e.name)).toContain('two')
    expect(c.offline).toBe(true)

    // Reconnect → sync replays the outbox.
    setOnline(true)
    inner.createEntry.mockResolvedValue({ id: 'server-2', name: 'two' })
    expect((await c.sync()).synced).toBe(1)
    expect(c.hasPending()).toBe(false)
    expect(inner.createEntry).toHaveBeenCalledWith({ name: 'two' })
  })

  test('a real error (bad token) surfaces instead of being queued', async () => {
    const inner = makeInner()
    inner.listEntries.mockRejectedValue(new Error('API token is invalid'))
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await expect(c.listEntries()).rejects.toThrow(/invalid/)
  })

  test('editing a still-queued create amends it in place, not a second op', async () => {
    const inner = makeInner()
    inner.listEntries.mockResolvedValueOnce([])
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.listEntries()
    setOnline(false)
    const created = await c.createEntry({ name: 'draft' })
    await c.updateEntry(created.id, { name: 'refined' })
    setOnline(true)
    inner.createEntry.mockResolvedValue({ id: 's', name: 'refined' })
    expect((await c.sync()).synced).toBe(1)
    expect(inner.createEntry).toHaveBeenCalledTimes(1)
    expect(inner.createEntry).toHaveBeenCalledWith({ name: 'refined' })
  })
})

describe('quick edits and delete', () => {
  beforeEach(() => { localStorage.clear(); setOnline(true) })

  test('passes the changed fields through to Notion when online', async () => {
    const inner = { ...makeInner(), updateEntry: vi.fn(async (id, e) => ({ ...e, id })) }
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.updateEntry('a', { id: 'a', attended: true }, ['attended'])
    expect(inner.updateEntry).toHaveBeenCalledWith('a', { id: 'a', attended: true }, ['attended'])
  })

  test('deleting an item that never reached Notion just drops it from the outbox', async () => {
    setOnline(false)
    const inner = { ...makeInner(), archiveEntry: vi.fn() }
    inner.listEntries.mockRejectedValue(offlineError())
    const c = createOfflineClient(inner, { databaseId: 'db' })
    const pending = await c.createEntry({ name: 'jotted offline' })
    await c.archiveEntry(pending.id)
    expect(inner.archiveEntry).not.toHaveBeenCalled()
    expect(c.hasPending()).toBe(false)
  })

  test('deleting a synced item offline refuses rather than queueing', async () => {
    setOnline(false)
    const inner = { ...makeInner(), archiveEntry: vi.fn() }
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await expect(c.archiveEntry('real-id')).rejects.toThrow(/connection/)
    expect(inner.archiveEntry).not.toHaveBeenCalled()
  })

  test('deleting online archives it, drops it from the cache and any queued edit', async () => {
    const inner = { ...makeInner(), archiveEntry: vi.fn() }
    inner.listEntries.mockResolvedValue([{ id: 'a', name: 'one' }, { id: 'b', name: 'two' }])
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.listEntries()
    await c.archiveEntry('a')
    expect(inner.archiveEntry).toHaveBeenCalledWith('a')
    setOnline(false)
    inner.listEntries.mockRejectedValue(offlineError()) // served from the cache now
    expect((await c.listEntries()).map(e => e.id)).toEqual(['b'])
  })
})

describe('quick edits queued offline replay only what they changed', () => {
  beforeEach(() => { localStorage.clear(); setOnline(true) })

  test('an offline ✓ syncs as an Attended-only write', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.updateEntry('a', { id: 'a', name: 'stale', attended: true }, ['attended'])
    setOnline(true)
    inner.updateEntry.mockResolvedValue({})
    await c.sync()
    expect(inner.updateEntry).toHaveBeenCalledWith('a', { id: 'a', name: 'stale', attended: true }, ['attended'])
  })

  test('two quick edits to the same item merge their fields', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.updateEntry('a', { id: 'a', attended: true }, ['attended'])
    await c.updateEntry('a', { id: 'a', attended: true, going: true }, ['going'])
    setOnline(true)
    inner.updateEntry.mockResolvedValue({})
    await c.sync()
    expect(inner.updateEntry).toHaveBeenCalledTimes(1)
    expect(inner.updateEntry.mock.calls[0][2]).toEqual(['attended', 'going'])
  })

  test('a full editor save in the mix makes the replay a full write', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.updateEntry('a', { id: 'a', attended: true }, ['attended'])
    await c.updateEntry('a', { id: 'a', attended: true, name: 'renamed' })
    setOnline(true)
    inner.updateEntry.mockResolvedValue({})
    await c.sync()
    expect(inner.updateEntry.mock.calls[0]).toHaveLength(2)
  })

  test('an edit queued before field lists existed still replays in full', async () => {
    localStorage.setItem('wanderlist_outbox:db', JSON.stringify([{ tempId: 'old', kind: 'update', id: 'a', entry: { id: 'a', name: 'x' } }]))
    const inner = makeInner()
    inner.updateEntry.mockResolvedValue({})
    const c = createOfflineClient(inner, { databaseId: 'db' })
    await c.sync()
    expect(inner.updateEntry).toHaveBeenCalledWith('a', { id: 'a', name: 'x' })
  })
})
