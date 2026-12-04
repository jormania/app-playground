import { test, expect, describe, beforeEach, vi } from 'vitest'
import { createOfflineClient } from './offlineClient.js'

// Tests run in the 'node' environment (vitest.config.js), so localStorage and
// navigator aren't provided — stub a minimal in-memory localStorage and a
// settable navigator.onLine, matching what the browser gives the real code.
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
  return {
    listEntries: vi.fn(),
    createEntry: vi.fn(),
    updateEntry: vi.fn(),
  }
}

const offlineError = () => new TypeError('Failed to fetch')

describe('createOfflineClient', () => {
  beforeEach(() => {
    localStorage.clear()
    setOnline(true)
  })

  test('caches the server list on a successful read', async () => {
    const inner = makeInner()
    const server = [{ id: 'a', date: '2026-06-24', entry: 'one' }]
    inner.listEntries.mockResolvedValue(server)
    const c = createOfflineClient(inner, { databaseId: 'db1' })

    const list = await c.listEntries()
    expect(list).toEqual(server)
    expect(c.offline).toBe(false)
    expect(JSON.parse(localStorage.getItem('jod_cache:db1'))).toEqual(server)
  })

  test('serves the cache (not an error) when the network is down', async () => {
    const inner = makeInner()
    const server = [{ id: 'a', date: '2026-06-24', entry: 'one' }]
    inner.listEntries.mockResolvedValueOnce(server)
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.listEntries() // prime the cache

    inner.listEntries.mockRejectedValueOnce(offlineError())
    const list = await c.listEntries()
    expect(list).toEqual(server)
    expect(c.offline).toBe(true)
  })

  test('a real (auth) error still rejects', async () => {
    const inner = makeInner()
    inner.listEntries.mockRejectedValue(new Error('API token is invalid.'))
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await expect(c.listEntries()).rejects.toThrow('API token is invalid.')
  })

  test('queues a create when offline and surfaces it optimistically', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })

    const entry = { date: '2026-06-25', entry: 'a fresh delight', tags: [], people: [] }
    const saved = await c.createEntry(entry)

    expect(inner.createEntry).not.toHaveBeenCalled()
    expect(saved.pending).toBe(true)
    expect(saved.id).toMatch(/^pending-/)
    expect(c.hasPending()).toBe(true)

    // It appears in the merged read even though the server knows nothing of it.
    inner.listEntries.mockRejectedValue(offlineError())
    const list = await c.listEntries()
    expect(list.find(e => e.date === '2026-06-25')?.pending).toBe(true)
  })

  test('queues an update when the live call drops mid-flight', async () => {
    const inner = makeInner()
    inner.updateEntry.mockRejectedValue(offlineError())
    const c = createOfflineClient(inner, { databaseId: 'db1' })

    const res = await c.updateEntry('real-1', { date: '2026-06-24', entry: 'edited', tags: [], people: [] })
    expect(res.pending).toBe(true)
    expect(c.hasPending()).toBe(true)
  })

  test('editing a still-queued entry amends the op in place (no double-write)', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })

    const created = await c.createEntry({ date: '2026-06-25', entry: 'first', tags: [], people: [] })
    await c.updateEntry(created.id, { date: '2026-06-25', entry: 'second', tags: [], people: [] })

    // Still one queued op, now carrying the edited text.
    const outbox = JSON.parse(localStorage.getItem('jod_outbox:db1'))
    expect(outbox).toHaveLength(1)
    expect(outbox[0].entry.entry).toBe('second')
  })

  test('sync() flushes the outbox in order and clears it', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.createEntry({ date: '2026-06-25', entry: 'one', tags: [], people: [] })
    await c.updateEntry('real-1', { date: '2026-06-24', entry: 'two', tags: [], people: [] })

    setOnline(true)
    inner.createEntry.mockResolvedValue({ id: 'new-1' })
    inner.updateEntry.mockResolvedValue({ id: 'real-1' })

    const synced = await c.sync()
    expect(synced).toBe(2)
    expect(inner.createEntry).toHaveBeenCalledOnce()
    expect(inner.updateEntry).toHaveBeenCalledWith('real-1', expect.objectContaining({ entry: 'two' }), expect.anything())
    expect(c.hasPending()).toBe(false)
  })

  test('sync() stops at the first failure, leaving the rest queued', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.createEntry({ date: '2026-06-25', entry: 'one', tags: [], people: [] })
    await c.createEntry({ date: '2026-06-26', entry: 'two', tags: [], people: [] })

    setOnline(true)
    inner.createEntry.mockResolvedValueOnce({ id: 'new-1' }).mockRejectedValueOnce(offlineError())
    const synced = await c.sync()
    expect(synced).toBe(1)
    expect(c.hasPending()).toBe(true)
  })

  test('a refusal blocks that op only; the ones after it still sync', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.updateEntry('real-1', { date: '2026-06-24', entry: 'one', tags: ['a,b'], people: [] })
    await c.createEntry({ date: '2026-06-26', entry: 'two', tags: [], people: [] })
    setOnline(true)
    inner.updateEntry.mockRejectedValueOnce(Object.assign(new Error('Invalid multi_select'), { status: 400 }))
    inner.createEntry.mockResolvedValue({ id: 'new-2' })
    expect(await c.sync()).toBe(1)
    const st = c.status()
    expect(st.pending).toBe(1)
    expect(st.blocked).toEqual([expect.objectContaining({ id: 'real-1', reason: 'refused', message: 'Invalid multi_select' })])
    // A later sync skips it until the writer retries.
    expect(await c.sync()).toBe(0)
    expect(inner.updateEntry).toHaveBeenCalledTimes(1)
    c.unblock(st.blocked[0].tempId)
    inner.updateEntry.mockResolvedValueOnce({ id: 'real-1' })
    expect(await c.sync()).toBe(1)
    expect(c.hasPending()).toBe(false)
  })

  test('a rate limit stops the replay without blocking anything', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.createEntry({ date: '2026-06-25', entry: 'one', tags: [], people: [] })
    setOnline(true)
    inner.createEntry.mockRejectedValueOnce(Object.assign(new Error('Too many requests'), { status: 429 }))
    expect(await c.sync()).toBe(0)
    expect(c.status()).toEqual(expect.objectContaining({ pending: 1, blocked: [], lastError: 'Too many requests' }))
  })

  test('a create that already landed (its answer was lost) is not sent twice', async () => {
    setOnline(false)
    const inner = { ...makeInner(), findOnDate: vi.fn() }
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.createEntry({ date: '2026-06-25', entry: 'the kettle sang ', tags: [], people: [] })
    setOnline(true)
    inner.findOnDate.mockResolvedValue([{ id: 'p1', date: '2026-06-25', entry: 'the kettle sang' }])
    expect(await c.sync()).toBe(1)
    expect(inner.createEntry).not.toHaveBeenCalled()
    expect(c.hasPending()).toBe(false)
  })

  test('a queued create for a day another device already filled is held, not duplicated', async () => {
    setOnline(false)
    const inner = { ...makeInner(), findOnDate: vi.fn() }
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    await c.createEntry({ date: '2026-06-25', entry: 'mine', tags: [], people: [] })
    setOnline(true)
    inner.findOnDate.mockResolvedValue([{ id: 'p1', date: '2026-06-25', entry: 'theirs' }])
    expect(await c.sync()).toBe(0)
    expect(inner.createEntry).not.toHaveBeenCalled()
    const [b] = c.status().blocked
    expect(b.reason).toBe('date-taken')
    // Withdrawn, it comes back whole so the app can keep it as a draft.
    expect(c.withdraw(b.tempId).entry.entry).toBe('mine')
    expect(c.hasPending()).toBe(false)
  })

  test('a conflict on replay is held with the remote copy; forcing it writes over', async () => {
    setOnline(false)
    const inner = makeInner()
    const c = createOfflineClient(inner, { databaseId: 'db1' })
    const base = { id: 'real-1', date: '2026-06-24', entry: 'old', tags: [], people: [] }
    await c.updateEntry('real-1', { ...base, entry: 'mine' }, { base })
    setOnline(true)
    const conflict = Object.assign(new Error('changed elsewhere'), { code: 'conflict', remote: { ...base, entry: 'theirs' } })
    inner.updateEntry.mockRejectedValueOnce(conflict)
    await c.sync()
    const [b] = c.status().blocked
    expect(b).toEqual(expect.objectContaining({ reason: 'conflict', remote: expect.objectContaining({ entry: 'theirs' }) }))
    c.unblock(b.tempId, { force: true })
    inner.updateEntry.mockResolvedValueOnce({ id: 'real-1' })
    await c.sync()
    expect(inner.updateEntry).toHaveBeenLastCalledWith('real-1', expect.objectContaining({ entry: 'mine' }), { base, force: true })
  })
})
