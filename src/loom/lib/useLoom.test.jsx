// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

// The hook is the optimistic layer over whichever client store.js hands it, so the
// client is faked here; the stub shape of the real ones is in localClient.js (R-017).
let client
let live = false
vi.mock('./store.js', () => ({
  getClient: () => client,
  isLive: () => live,
  getDatabaseId: () => 'db1',
}))

import { useLoom } from './useLoom.js'

const T1 = { id: 'a', title: 'One', skein: null, day: null, order: 0, done: false }

// Rejects on a later macrotask, as a network failure does: the optimistic render
// (which is what captures the previous thread to revert to) has flushed by then.
const failLater = message => () => new Promise((_, reject) => setTimeout(() => reject(new Error(message)), 0))

const makeClient = (over = {}) => ({
  listThreads: vi.fn(async () => [T1]),
  createThread: vi.fn(async t => ({ ...t, id: 'real-1' })),
  updateThread: vi.fn(async () => {}),
  removeThread: vi.fn(async () => {}),
  ...over,
})

const ready = async (over) => {
  client = makeClient(over)
  const hook = renderHook(() => useLoom())
  await waitFor(() => expect(hook.result.current.status).not.toBe('loading'))
  return hook
}

beforeEach(() => { live = false })
afterEach(() => { vi.useRealTimers() })

describe('loading', () => {
  it('lists threads from the client and reports ready', async () => {
    const { result } = await ready()
    expect(result.current.status).toBe('ready')
    expect(result.current.threads).toEqual([T1])
  })

  it('reports an error with the failure message when the list fails', async () => {
    const { result } = await ready({ listThreads: vi.fn(async () => { throw new Error('nope') }) })
    expect(result.current.status).toBe('error')
    expect(result.current.error).toBe('nope')
  })

  it('falls back to a default message when the failure carries none', async () => {
    const { result } = await ready({ listThreads: vi.fn(async () => { throw {} }) })
    expect(result.current.error).toBe('Could not reach the loom.')
  })

  it('reports mode from isLive, and reload fetches again', async () => {
    live = true
    const { result } = await ready()
    expect(result.current.mode).toBe('live')
    await act(async () => { await result.current.reload() })
    expect(client.listThreads).toHaveBeenCalledTimes(2)
  })
})

describe('addThread', () => {
  it('shows a pending temp thread at once, then swaps in the saved one', async () => {
    let resolve
    const { result } = await ready({ createThread: vi.fn(() => new Promise(r => { resolve = r })) })
    let tmp
    act(() => { tmp = result.current.addThread({ title: 'New' }) })
    expect(tmp).toMatch(/^tmp-/)
    const optimistic = result.current.threads.find(t => t.id === tmp)
    expect(optimistic).toMatchObject({ title: 'New', pending: true, done: false, order: 0, skein: null })
    await act(async () => { resolve({ title: 'New', id: 'real-9' }) })
    expect(result.current.threads.find(t => t.id === 'real-9')).toMatchObject({ pending: false })
    expect(result.current.threads.some(t => t.id === tmp)).toBe(false)
  })

  it('hands out distinct temp ids within one tick', async () => {
    const { result } = await ready()
    let a, b
    act(() => { a = result.current.addThread({ title: 'x' }); b = result.current.addThread({ title: 'y' }) })
    expect(a).not.toBe(b)
  })

  it('rolls back and flashes the message when the create fails', async () => {
    const { result } = await ready({ createThread: vi.fn(async () => { throw new Error('refused') }) })
    await act(async () => { result.current.addThread({ title: 'New' }) })
    expect(result.current.threads).toEqual([T1])
    expect(result.current.error).toBe('refused')
  })
})

describe('patchThread', () => {
  it('applies the change at once and persists it', async () => {
    const { result } = await ready()
    await act(async () => { result.current.patchThread('a', { title: 'Two' }) })
    expect(result.current.threads[0].title).toBe('Two')
    expect(client.updateThread).toHaveBeenCalledWith('a', { title: 'Two' })
  })

  it('does not call the client for a thread whose create is still in flight', async () => {
    const { result } = await ready({ createThread: vi.fn(() => new Promise(() => {})) })
    let tmp
    act(() => { tmp = result.current.addThread({ title: 'New' }) })
    act(() => { result.current.patchThread(tmp, { title: 'Newer' }) })
    expect(result.current.threads.find(t => t.id === tmp).title).toBe('Newer')
    expect(client.updateThread).not.toHaveBeenCalled()
  })

  it('reverts to the previous thread and flashes when the save fails', async () => {
    const { result } = await ready({ updateThread: vi.fn(failLater('conflict')) })
    act(() => { result.current.patchThread('a', { title: 'Two' }) })
    await act(async () => { await new Promise(r => setTimeout(r, 5)) })
    expect(result.current.threads[0]).toEqual(T1)
    expect(result.current.error).toBe('conflict')
  })

  it('toggleWoven patches done', async () => {
    const { result } = await ready()
    await act(async () => { result.current.toggleWoven('a', true) })
    expect(client.updateThread).toHaveBeenCalledWith('a', { done: true })
    expect(result.current.threads[0].done).toBe(true)
  })
})

describe('removeThread', () => {
  it('removes at once and persists', async () => {
    const { result } = await ready()
    await act(async () => { result.current.removeThread('a') })
    expect(result.current.threads).toEqual([])
    expect(client.removeThread).toHaveBeenCalledWith('a')
  })

  it('restores the thread and flashes when the delete fails', async () => {
    const { result } = await ready({ removeThread: vi.fn(failLater('locked')) })
    act(() => { result.current.removeThread('a') })
    await act(async () => { await new Promise(r => setTimeout(r, 5)) })
    expect(result.current.threads).toEqual([T1])
    expect(result.current.error).toBe('locked')
  })

  it('never calls the client for a temp id', async () => {
    const { result } = await ready({ createThread: vi.fn(() => new Promise(() => {})) })
    let tmp
    act(() => { tmp = result.current.addThread({ title: 'New' }) })
    act(() => { result.current.removeThread(tmp) })
    expect(client.removeThread).not.toHaveBeenCalled()
    expect(result.current.threads).toEqual([T1])
  })
})

describe('the flashed error', () => {
  const fail = async result => {
    act(() => { result.current.patchThread('a', { title: 'Two' }) })
    await act(async () => { await new Promise(r => setTimeout(r, 5)) })
  }

  it('clears itself after a few seconds', async () => {
    const { result } = await ready({ updateThread: vi.fn(failLater('conflict')) })
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    act(() => { result.current.patchThread('a', { title: 'Two' }) })
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    expect(result.current.error).toBe('conflict')
    await act(async () => { await vi.advanceTimersByTimeAsync(4300) })
    expect(result.current.error).toBe('')
  })

  it('dismissError clears it sooner', async () => {
    const { result } = await ready({ updateThread: vi.fn(failLater('conflict')) })
    await fail(result)
    expect(result.current.error).toBe('conflict')
    act(() => { result.current.dismissError() })
    expect(result.current.error).toBe('')
  })
})

describe('the trash', () => {
  const GONE = { id: 'g', title: 'Gone', skein: 'Focus', day: null, order: 100, done: false, trashedAt: '2026-12-06T10:00:00Z' }

  it('lists through the client, or answers empty when the client has no trash', async () => {
    const { result } = await ready({ listTrashed: vi.fn(async () => [GONE]) })
    expect(await result.current.listTrashed()).toEqual([GONE])
    const plain = await ready()
    expect(await plain.result.current.listTrashed()).toEqual([])
  })

  it('restores the same row, then writes its fresh rank', async () => {
    const { result } = await ready({
      restoreThread: vi.fn(async () => ({ ...GONE, trashedAt: undefined })),
    })
    let ok
    await act(async () => { ok = await result.current.restoreThread(GONE, 2000) })
    expect(ok).toBe(true)
    expect(client.restoreThread).toHaveBeenCalledWith('g')
    expect(client.updateThread).toHaveBeenCalledWith('g', { order: 2000 })
    const back = result.current.threads.find(t => t.id === 'g')
    expect(back).toMatchObject({ id: 'g', order: 2000 })
    expect(back.pending).toBeFalsy()
    expect(back).not.toHaveProperty('trashedAt', expect.anything())
  })

  it('withdraws the row and flashes when the restore fails', async () => {
    const { result } = await ready({ restoreThread: vi.fn(failLater('gone for good')) })
    let ok
    await act(async () => { ok = await result.current.restoreThread(GONE, 2000) })
    expect(ok).toBe(false)
    expect(result.current.threads.map(t => t.id)).toEqual(['a'])
    expect(result.current.error).toBe('gone for good')
  })

  it('removeThread resolves once the delete has landed', async () => {
    const { result } = await ready()
    let landed
    await act(async () => { landed = await result.current.removeThread('a') })
    expect(landed).toEqual({ ok: true, id: 'a' })
  })
})

// ── LOOM_AUDIT.md P0-1…P0-3, P0-7: the probes that once proved each defect ────
const deferred = () => { let r, j; const p = new Promise((a, b) => { r = a; j = b }); return { p, r, j } }
const tick = () => new Promise(r => setTimeout(r, 0))

describe('writes made while a create is on its way', () => {
  it('A1: a patch made during a create is kept on screen and sent once it lands', async () => {
    const d = deferred()
    const { result } = await ready({ createThread: vi.fn(() => d.p) })
    let tmp
    act(() => { tmp = result.current.addThread({ title: 'New', order: 1000 }) })
    act(() => { result.current.patchThread(tmp, { done: true, order: -500 }) })
    await act(async () => { d.r({ id: 'real', title: 'New', skein: null, day: null, order: 1000, done: false }); await tick() })
    expect(result.current.threads.find(x => x.id === 'real')).toMatchObject({ done: true, order: -500 })
    expect(client.updateThread).toHaveBeenCalledWith('real', { done: true, order: -500 })
  })

  it('A2: a delete made during a create archives the page as soon as it exists', async () => {
    const d = deferred()
    const { result } = await ready({ createThread: vi.fn(() => d.p) })
    let tmp, removal
    act(() => { tmp = result.current.addThread({ title: 'Ghost' }) })
    act(() => { removal = result.current.removeThread(tmp) })
    await act(async () => { d.r({ id: 'real-ghost', title: 'Ghost' }); await tick() })
    expect(result.current.threads.some(x => x.title === 'Ghost')).toBe(false)
    expect(client.removeThread).toHaveBeenCalledWith('real-ghost')
    await expect(removal).resolves.toEqual({ ok: true, id: 'real-ghost' })
  })

  it('A2: a later patch to the old temp id reaches the real page', async () => {
    const { result } = await ready()
    let tmp
    await act(async () => { tmp = result.current.addThread({ title: 'x' }); await tick() })
    await act(async () => { result.current.patchThread(tmp, { title: 'y' }); await tick() })
    expect(client.updateThread).toHaveBeenCalledWith('real-1', { title: 'y' })
  })
})

describe('failed writes put back only what they changed', () => {
  it('A3: a failed earlier patch never reverts a later successful one', async () => {
    const slow = deferred()
    const { result } = await ready({
      updateThread: vi.fn((id, p) => ('done' in p ? slow.p : Promise.resolve())),
    })
    act(() => { result.current.patchThread('a', { done: true }) })
    await act(async () => { result.current.patchThread('a', { title: 'Renamed' }) })
    await act(async () => { slow.j(new Error('boom')); await tick() })
    expect(result.current.threads[0]).toMatchObject({ title: 'Renamed', done: false })
  })

  it('a failed field already overwritten by a newer edit is left alone', async () => {
    const slow = deferred()
    let n = 0
    const { result } = await ready({ updateThread: vi.fn(() => (n++ === 0 ? slow.p : Promise.resolve())) })
    act(() => { result.current.patchThread('a', { title: 'Two' }) })
    await act(async () => { result.current.patchThread('a', { title: 'Three' }) })
    await act(async () => { slow.j(new Error('boom')); await tick() })
    expect(result.current.threads[0].title).toBe('Three')
  })
})

describe('restore', () => {
  it('A4: a restore that lands keeps the row even when the rank write is refused', async () => {
    const { result } = await ready({
      restoreThread: vi.fn(async () => ({ id: 'g', title: 'Gone', order: 5, done: false })),
      updateThread: vi.fn(async () => { throw Object.assign(new Error('bad'), { status: 400 }) }),
    })
    let ok
    await act(async () => { ok = await result.current.restoreThread({ id: 'g', title: 'Gone', order: 5 }, 9000) })
    expect(ok).toBe(true)
    expect(result.current.threads.find(t => t.id === 'g')).toMatchObject({ order: 5 })
  })
})

describe('live mode offline', () => {
  beforeEach(() => { localStorage.clear() })
  const offline = () => Promise.reject(new TypeError('Failed to fetch'))

  it('keeps a patch that fails for a "not now" reason and replays it on refresh', async () => {
    live = true
    let down = true
    const update = vi.fn(p => (down ? offline() : Promise.resolve(p)))
    const { result } = await ready({ updateThread: vi.fn((id, p) => update(p)) })
    await act(async () => { result.current.patchThread('a', { title: 'Kept' }); await tick() })
    expect(result.current.threads[0].title).toBe('Kept')
    expect(result.current.offline).toBe(true)
    expect(result.current.queued).toBe(1)
    expect(JSON.parse(localStorage.getItem('loom_outbox:db1'))).toHaveLength(1)
    down = false
    await act(async () => { await result.current.refresh() })
    expect(update).toHaveBeenLastCalledWith({ title: 'Kept' })
    expect(result.current.queued).toBe(0)
    expect(result.current.offline).toBe(false)
  })

  it('opens on the cached board when the first load is offline', async () => {
    live = true
    localStorage.setItem('loom_cache:db1', JSON.stringify([{ ...T1, title: 'Cached' }]))
    const { result } = await ready({ listThreads: vi.fn(offline) })
    expect(result.current.status).toBe('ready')
    expect(result.current.threads[0].title).toBe('Cached')
    expect(result.current.offline).toBe(true)
  })

  it('a refused write (4xx) is put back, not queued', async () => {
    live = true
    const { result } = await ready({ updateThread: vi.fn(async () => { throw Object.assign(new Error('x'), { status: 400 }) }) })
    await act(async () => { result.current.patchThread('a', { title: 'No' }); await tick() })
    expect(result.current.threads[0].title).toBe('One')
    expect(result.current.queued).toBe(0)
  })

  it('a create made offline is replayed once, and adopts a page an earlier attempt left', async () => {
    live = true
    let down = true
    const create = vi.fn(async t => (down ? offline() : { ...t, id: 'new-1' }))
    const findCreated = vi.fn(async () => null)
    const { result } = await ready({ createThread: create, findCreated })
    await act(async () => { result.current.addThread({ title: 'Later' }); await tick() })
    expect(result.current.queued).toBe(1)
    down = false
    await act(async () => { await result.current.refresh() })
    expect(findCreated).toHaveBeenCalled()
    expect(create).toHaveBeenCalledTimes(2)
    expect(result.current.threads.some(t => t.id === 'new-1')).toBe(true)
    expect(result.current.threads.some(t => String(t.id).startsWith('tmp-'))).toBe(false)
  })

  it('an edit made while a queued create is being replayed is not lost (final review)', async () => {
    live = true
    let down = true
    let land
    const create = vi.fn(t => (down ? offline() : new Promise(res => { land = () => res({ ...t, id: 'new-1' }) })))
    const update = vi.fn(async () => {})
    const { result } = await ready({ createThread: create, updateThread: update, findCreated: vi.fn(async () => null) })
    let tmp
    await act(async () => { tmp = result.current.addThread({ title: 'First' }); await tick() })
    down = false
    let flushing
    await act(async () => { flushing = result.current.refresh(); await tick() })
    await act(async () => { result.current.patchThread(tmp, { title: 'Renamed' }); await tick() })
    await act(async () => { land(); await flushing; await tick() })
    expect(update).toHaveBeenCalledWith('new-1', { title: 'Renamed' })
    expect(result.current.threads.find(t => t.id === 'new-1').title).toBe('Renamed')
    expect(result.current.queued).toBe(0)
  })

  it('a replayed create looks for the title it first sent, not one edited offline', async () => {
    live = true
    let down = true
    const create = vi.fn(async t => (down ? offline() : { ...t, id: 'twin' }))
    const findCreated = vi.fn(async ({ title }) => (title === 'Buy wool' ? { id: 'landed', title: 'Buy wool', skein: null, day: null, order: 0, done: false } : null))
    const update = vi.fn(async () => {})
    const { result } = await ready({ createThread: create, updateThread: update, findCreated })
    let tmp
    await act(async () => { tmp = result.current.addThread({ title: 'Buy wool' }); await tick() })
    await act(async () => { result.current.patchThread(tmp, { title: 'Buy blue wool' }); await tick() })
    down = false
    await act(async () => { await result.current.refresh() })
    expect(create).toHaveBeenCalledTimes(1) // the first, failed attempt only
    expect(update).toHaveBeenCalledWith('landed', { title: 'Buy blue wool' })
  })

  it('undo of an offline delete that has since been sent says so, so the caller restores it', async () => {
    live = true
    let down = true
    const remove = vi.fn(async () => (down ? offline() : undefined))
    const { result } = await ready({ removeThread: remove })
    let removal
    await act(async () => { removal = result.current.removeThread('a'); await tick() })
    expect((await removal).queued).toBe(true)
    down = false
    await act(async () => { await result.current.refresh() })
    let back
    act(() => { back = result.current.unremove(T1) })
    expect(back).toBe(false)
  })

  it('keeps a create still on the wire out of the offline cache', async () => {
    live = true
    const { result } = await ready({ createThread: vi.fn(() => new Promise(() => {})) })
    await act(async () => { result.current.addThread({ title: 'In flight' }); await tick() })
    const cached = JSON.parse(localStorage.getItem('loom_cache:db1'))
    expect(cached.some(t => t.title === 'In flight')).toBe(false)
  })

  it('refresh merges a fresh list but keeps rows still on their way', async () => {
    live = true
    const lists = [[T1], [{ ...T1, title: 'From Notion' }, { id: 'b', title: 'Other device', skein: null, day: null, order: 1, done: false }]]
    const { result } = await ready({ listThreads: vi.fn(async () => lists.shift() || []) })
    await act(async () => { await result.current.refresh() })
    expect(result.current.threads.map(t => t.title).sort()).toEqual(['From Notion', 'Other device'])
  })
})
