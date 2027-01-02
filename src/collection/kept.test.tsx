// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useRef } from 'react'
import { memoryStore, type KeyValueStore } from '../shared/kvStore'
import { useKept, type KeepOptions, type Showing } from './kept'

interface Lib { things: string[]; note?: string }
const EMPTY: Lib = { things: [] }
const DEMO: Lib = { things: ['demo'] }
beforeEach(() => { localStorage.clear(); location.hash = '' })
afterEach(cleanup)

const tab = async (store: KeyValueStore, more: Partial<KeepOptions<Lib>> = {}) => {
  const r = renderHook(() => {
    const libRef = useRef<Lib>(EMPTY)
    const showingRef = useRef<Showing>('demo')
    return { libRef, ...useKept<Lib>({ store, libRef, showingRef, empty: EMPTY, key: 'library', channel: 'kept-test', showingKey: 'kept-test:showing', demo: (was) => was ?? DEMO, yours: (own) => !!own?.things.length, has: (l, id) => l.things.includes(id), ...more }) }
  })
  await waitFor(() => expect(r.result.current.ready).toBe(true))
  return r
}
const add = (x: string) => (l: Lib): Lib => ({ ...l, things: [...l.things, x] })
/** A store whose writes take a moment, as a phone's do. */
const slow = (s: KeyValueStore, ms = 15): KeyValueStore => ({ ...s, update: async (k, fn) => { await new Promise((f) => setTimeout(f, ms)); return s.update(k, fn) } })

describe('a library kept on the device', () => {
  it('opens on the demo until there is something of yours', async () => {
    expect((await tab(memoryStore())).result.current.showing).toBe('demo')
    cleanup()
    expect((await tab(memoryStore({ library: { things: ['a'] } }))).result.current.lib.things).toEqual(['a'])
  })
  it('goes by what you chose last, and keeps a demo only where it is to last', async () => {
    localStorage.setItem('kept-test:showing', '"demo"')
    const store = memoryStore({ library: { things: ['a'] } })
    const r = await tab(store)
    expect(r.result.current.showing).toBe('demo')
    await act(async () => { await r.result.current.change(add('x')) })
    expect(r.result.current.lib.things).toEqual(['demo', 'x'])
    expect(await store.keys()).toEqual(['library'])
    cleanup()
    const kept = await tab(store, { demoKey: 'demo-library' })
    await act(async () => { await kept.result.current.change(add('x')) })
    expect(await store.get('demo-library')).toEqual({ things: ['demo', 'x'] })
    expect(await store.get('library')).toEqual({ things: ['a'] })
  })
  it('opens yours for a link that names something in it, though the demo was open last', async () => {
    localStorage.setItem('kept-test:showing', '"demo"')
    location.hash = '#/thing/a%20b'
    const store = memoryStore({ library: { things: ['a b'] } })
    expect((await tab(store)).result.current.showing).toBe('mine')
    cleanup()
    localStorage.setItem('kept-test:showing', '"demo"')
    location.hash = '#/thing/demo'
    expect((await tab(store)).result.current.showing).toBe('demo')
  })
  it('keeps what two tabs change at the same moment', async () => {
    const store = slow(memoryStore({ library: { things: ['a'] } }))
    const [one, two] = [await tab(store), await tab(store)]
    await act(async () => { await Promise.all([one.result.current.change(add('b')), two.result.current.change(add('c')), one.result.current.change(add('d'))]) })
    await waitFor(() => { for (const t of [one, two]) expect([...t.result.current.lib.things].sort()).toEqual(['a', 'b', 'c', 'd']) })
    expect((await store.get<Lib>('library'))!.things.length).toBe(4)
  })
  it('erases yours and leaves the demo, or the other way round, and the other tab sees it', async () => {
    const store = memoryStore({ library: { things: ['a'] }, 'cover:a': 'x', 'demo-library': { things: ['demo', 'mine too'] } })
    const [one, two] = [await tab(store, { demoKey: 'demo-library' }), await tab(store, { demoKey: 'demo-library' })]
    await act(async () => { await one.result.current.wipe(); await one.result.current.load('mine') })
    expect(one.result.current.lib).toEqual(EMPTY)
    await waitFor(() => expect(two.result.current.lib.things).toEqual([]))
    expect(await store.get('cover:a')).toBeUndefined()
    expect(await store.get('demo-library')).toEqual({ things: ['demo', 'mine too'] })
    await act(async () => { one.result.current.show('demo') })
    await waitFor(() => expect(one.result.current.lib.things).toEqual(['demo', 'mine too']))
    await act(async () => { await one.result.current.wipe(); await one.result.current.load('demo') })
    expect(one.result.current.lib).toEqual(DEMO)
  })
  it('takes an Undo off the screen with the library it is about, and leaves a plain line', async () => {
    const r = await tab(memoryStore({ library: { things: ['a'] } }))
    await act(async () => { r.result.current.toast('Saved'); r.result.current.toast({ message: 'Deleted', actionLabel: 'Undo', onAction: () => {} }) })
    expect(r.result.current.toasts.toasts.length).toBe(2)
    await act(async () => { r.result.current.show('demo') })
    await waitFor(() => expect(r.result.current.showing).toBe('demo'))
    expect(r.result.current.toasts.toasts.map((t) => t.message)).toEqual(['Saved'])
  })
  it('shows the one asked for last, however long the other takes', async () => {
    const s = memoryStore({ library: { things: ['a'] } })
    const r = await tab({ ...s, get: async <T,>(k: string) => { if (k === 'library') await new Promise((f) => setTimeout(f, 30)); return s.get<T>(k) } })
    await act(async () => { r.result.current.show('mine'); r.result.current.show('demo'); await new Promise((f) => setTimeout(f, 60)) })
    expect(r.result.current.showing).toBe('demo')
    expect(r.result.current.lib).toEqual(DEMO)
  })
  it('says so when a change couldn’t be kept, and opens all the same when nothing can be read', async () => {
    const s = memoryStore({ library: { things: ['a'] } })
    const r = await tab({ ...s, update: async () => { throw new Error('The disk is full.') } })
    let kept = true
    await act(async () => { kept = await r.result.current.change(add('b')) })
    expect(kept).toBe(false)
    expect(r.result.current.toasts.toasts.at(-1)!.message).toBe('That couldn’t be saved on this device: The disk is full.')
    cleanup()
    localStorage.setItem('kept-test:showing', '"mine"')
    const no = await tab({ ...s, get: async () => { throw new Error('No storage here.') } })
    expect(no.result.current.toasts.toasts.at(-1)!.message).toBe('No storage here.')
  })
  it('reads a library from before a field was added', async () => {
    const r = await tab(memoryStore({ library: { things: ['a'] } }), { empty: { things: [], note: 'new' } })
    expect(r.result.current.lib).toEqual({ things: ['a'], note: 'new' })
  })
})
