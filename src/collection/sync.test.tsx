// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryStore } from '../shared/kvStore'
import { neverSentTo, useKeepsInStep, useRounds, type SyncState } from './sync'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('going round to Notion', () => {
  const rounds = (round: Parameters<typeof useRounds>[0]['round'], over?: () => void) => renderHook(({ linked }) => useRounds({ lock: 'sync-test', linked, link: 'page', round, over }), { initialProps: { linked: true } })
  it('goes one at a time, and once more for all that was asked meanwhile', async () => {
    let [now, most, n] = [0, 0, 0]
    const r = rounds(async (_, set) => { n += 1; now += 1; most = Math.max(most, now); await new Promise((f) => setTimeout(f, 100)); now -= 1; set({ state: 'idle', refused: [] }) })
    act(() => { for (let i = 0; i < 4; i++) void r.result.current.syncing() })
    expect(r.result.current.running()).toBe(true)
    expect(r.result.current.sync.state).toBe('busy')
    await wait(500)
    expect([n, most, r.result.current.sync.state, r.result.current.running()]).toEqual([2, 1, 'idle', false])
  })
  it('says why it failed, and can be asked again', async () => {
    let fail = true
    const over = vi.fn()
    const r = rounds(async (_, set) => { if (fail) throw new Error('Notion is down.'); set({ state: 'idle', refused: [] }) }, over)
    let fine: boolean | undefined
    await act(async () => { fine = await r.result.current.syncing() })
    expect([fine, r.result.current.sync.state, r.result.current.sync.error, over.mock.calls.length]).toEqual([false, 'failed', 'Notion is down.', 1])
    fail = false
    await act(async () => { fine = await r.result.current.syncing() })
    expect([fine, r.result.current.sync.state, r.result.current.sync.error]).toEqual([true, 'idle', undefined])
  })
  it('has nothing to say once disconnected, though a round was still going', async () => {
    const r = rounds(async (_, set) => { await new Promise((f) => setTimeout(f, 100)); set({ state: 'idle', refused: [{ id: 'a', name: 'A', why: '' }] }) })
    act(() => { void r.result.current.syncing() })
    r.rerender({ linked: false })
    await wait(200)
    expect(r.result.current.sync).toEqual({ state: 'off', refused: [] })
    await act(async () => { expect(await r.result.current.syncing()).toBe(false) })
  })
})

describe('when it goes round', () => {
  const IDLE: SyncState = { state: 'idle', refused: [] }
  const keeps = (first: { awake: boolean; held: boolean; changed: unknown; unsent: number; sync: SyncState }) => {
    const syncNow = vi.fn(async () => {})
    const now = () => new Date('2027-01-02T12:00:00')
    return { syncNow, ...renderHook((p) => useKeepsInStep({ ...p, syncNow, now }), { initialProps: first }) }
  }
  it('goes on opening, and a moment after the last of several changes', async () => {
    const p = { awake: true, held: false, changed: 0, unsent: 0, sync: IDLE }
    const k = keeps(p)
    expect(k.syncNow).toHaveBeenCalledTimes(1)
    k.rerender({ ...p, unsent: 1, changed: 1 }); await wait(1000)
    k.rerender({ ...p, unsent: 1, changed: 2 }); await wait(1000)
    expect(k.syncNow).toHaveBeenCalledTimes(1)
    await wait(600)
    expect(k.syncNow).toHaveBeenCalledTimes(2)
  })
  it('waits while something is at work, and sends at its end', async () => {
    const p = { awake: true, held: true, changed: 0, unsent: 3, sync: IDLE }
    const k = keeps(p)
    await wait(10_000)
    expect(k.syncNow).toHaveBeenCalledTimes(1)
    k.rerender({ ...p, held: false }); await wait(1500)
    expect(k.syncNow).toHaveBeenCalledTimes(2)
  })
  it('tries again a minute after it failed, and never by itself what Notion refused', async () => {
    const p = { awake: true, held: false, changed: 0, unsent: 1, sync: { state: 'failed', error: 'x', refused: [{ id: 'a', name: 'A', why: '' }] } as SyncState }
    const k = keeps(p)
    await wait(59_000)
    expect(k.syncNow).toHaveBeenCalledTimes(1)
    await wait(1000)
    expect(k.syncNow).toHaveBeenCalledTimes(2)
    k.rerender({ ...p, sync: { ...p.sync, state: 'idle' } }); await wait(300_000)
    expect(k.syncNow).toHaveBeenCalledTimes(2)
  })
  it('rests while the demo is open, or there is no connection, and goes when that is over', async () => {
    const p = { awake: false, held: false, changed: 0, unsent: 2, sync: IDLE }
    const k = keeps(p)
    await wait(120_000)
    expect(k.syncNow).not.toHaveBeenCalled()
    k.rerender({ ...p, awake: true })
    expect(k.syncNow).toHaveBeenCalledTimes(1)
  })
})

describe('which databases have had nothing from here', () => {
  const WHICH = ['a', 'b'] as const
  it('is none the first time, all on another page, and the one that was made anew', async () => {
    const store = memoryStore()
    const ask = async (page: string, ids: { a: string; b: string }) => { const r = await neverSentTo(store, page, ids, WHICH); await r.noted(); return r.other }
    expect(await ask('p1', { a: '1', b: '2' })).toEqual([])
    expect(await ask('p1', { a: '1', b: '2' })).toEqual([])
    expect(await ask('p1', { a: '1', b: '3' })).toEqual(['b'])
    expect(await ask('p2', { a: '4', b: '5' })).toEqual(['a', 'b'])
  })
  it('is asked again when the round stopped before it was noted', async () => {
    const store = memoryStore({ 'sent-to': 'p1', 'sent-tables': { a: '1', b: '2' } })
    expect((await neverSentTo(store, 'p2', { a: '3', b: '4' }, WHICH)).other).toEqual(['a', 'b'])
    expect((await neverSentTo(store, 'p2', { a: '3', b: '4' }, WHICH)).other).toEqual(['a', 'b'])
  })
})
