import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useToastStack, type ToastInput } from '../ds'
import type { KeyValueStore } from '../shared/kvStore'
import { readJson, writeJson } from '../shared/storage'

/** The demo, or what is yours. They never mix. */
export type Showing = 'demo' | 'mine'
export const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')

export interface KeepOptions<L extends object> {
  store: KeyValueStore
  /** What is on the screen, and which of the two, as they are at this moment: for whoever finishes later than it began. */ libRef: RefObject<L>; showingRef: RefObject<Showing>
  /** A library with nothing in it. */ empty: L
  /** Where yours is kept in the store. */ key: string
  /** Where the demo is, if what you do to it is to last. Without it, it is made anew each time. */ demoKey?: string
  /** Said on, for the app's other tabs and the Cabinet. */ channel: string
  /** In localStorage: which of the two was shown last. */ showingKey: string
  /** The demo to show, given the one that was kept. */ demo: (kept: L | undefined) => L
  /** Is there anything of yours, here or in Notion? Then a first visit opens on that. */ yours: (own: L | undefined) => boolean
  /** Is this thing in it? For a link that names one: the demo you left open must not hide it. */ has: (l: L, id: string) => boolean
  /** What a library needs put right, or looked up, each time it is opened. */ opened?: (s: Showing) => Promise<void>
}
export interface Kept<L> {
  lib: L
  ready: boolean
  showing: Showing
  /** Change what is on the screen at once, and then what is kept. False when it couldn't be kept, which has been said then. */
  change: (fn: (l: L) => L, where?: Showing) => Promise<boolean>
  /** Yours, whichever of the two is on the screen. */
  mine: () => Promise<L>
  /** What is kept of yours, with what another tab has put there: its word of it may still be on the way. */
  catchUp: () => Promise<void>
  load: (s: Showing) => Promise<void>
  show: (s: Showing) => void
  /** Empties what is showing, and tells the other tabs. Call `load` after it. */
  wipe: () => Promise<void>
  /** A line that says what just happened. */
  toast: (t: ToastInput | string) => void
  toasts: ReturnType<typeof useToastStack>
}

/**
 * The library of one app on this device: read when it opens, changed on the screen and in the store together, and the same in
 * every tab. All three had this written out for themselves, and what was put right in one stayed wrong in the others
 * (January 2027): change it here.
 */
export function useKept<L extends object>(given: KeepOptions<L>): Kept<L> {
  const { store, empty, key, demoKey, channel: name, showingKey, libRef, showingRef } = given
  const o = useRef(given)
  o.current = given
  const toasts = useToastStack()
  const { push } = toasts
  const said = useRef(toasts)
  said.current = toasts
  const toast = useCallback((t: ToastInput | string) => { push(typeof t === 'string' ? { message: t } : t) }, [push])
  const [showing, setShowing] = useState<Showing>('demo')
  const [lib, setLib] = useState<L>(empty)
  const [ready, setReady] = useState(false)
  const channel = useRef<BroadcastChannel | null>(null)
  const made = useRef(0)
  const put = useCallback((l: L) => { libRef.current = l; setLib(l) }, [libRef])

  const mine = useCallback(async () => (showingRef.current === 'mine' ? libRef.current : { ...empty, ...(await store.get<L>(key)) }), [store, key, empty, libRef, showingRef])
  const catchUp = useCallback(async () => {
    for (let n = -1; n !== made.current;) {
      n = made.current
      // Written back as it is, so that it waits for the changes still being written.
      const l = await store.update<L>(key, (x) => ({ ...empty, ...x }))
      if (showingRef.current !== 'mine') return
      // The same list in new clothes is no news: whoever acts on a change of the list would start over, without end.
      if (n === made.current && JSON.stringify(l) !== JSON.stringify(libRef.current)) put(l)
    }
  }, [store, key, empty, put, libRef, showingRef])
  const change = useCallback(async (fn: (l: L) => L, where: Showing = showingRef.current): Promise<boolean> => {
    if (where === showingRef.current) { made.current += 1; put(fn(libRef.current)) }
    const at = where === 'mine' ? key : demoKey
    if (!at) return true
    try {
      await store.update<L>(at, (l) => fn({ ...empty, ...l }))
      channel.current?.postMessage('changed')
      return true
    } catch (e) { toast({ message: `That couldn’t be saved on this device: ${message(e)}`, tone: 'danger' }); return false }
  }, [store, key, demoKey, empty, toast, put, libRef, showingRef])

  /** Which one was asked for last: an answer to the one before it comes too late. */
  const turn = useRef(0)
  const load = useCallback(async (s: Showing) => {
    const asked = (turn.current += 1)
    const at = s === 'mine' ? key : demoKey
    const kept = at ? await store.get<L>(at) : undefined
    const l = s === 'mine' ? kept : o.current.demo(kept)
    if (s === 'demo' && at && l !== kept) await store.set(at, l)
    if (asked !== turn.current) return
    showingRef.current = s
    put({ ...empty, ...l })
    setShowing(s)
    await o.current.opened?.(s)
    setReady(true)
  }, [store, key, demoKey, empty, put, showingRef])
  useEffect(() => {
    let here = true
    void (async () => {
      const chosen = readJson<unknown>(showingKey, null)
      const own = await store.get<L>(key).catch(() => undefined)
      // A first visit opens on the demo, so the app is never an empty page.
      let s: Showing = chosen === 'demo' || chosen === 'mine' ? chosen : o.current.yours(own) ? 'mine' : 'demo'
      // A link from a sister app names something of yours, whatever was open here last.
      if (s === 'demo' && own) { const id = named(location.hash); if (id && o.current.has(own, id) && !o.current.has(o.current.demo(undefined), id)) { s = 'mine'; writeJson(showingKey, s) } }
      if (here) await load(s)
    })().catch((e) => { toast({ message: message(e), tone: 'danger' }); setReady(true) })
    return () => { here = false }
  }, [load, store, key, showingKey, toast])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const c = new BroadcastChannel(name)
    channel.current = c
    // Through catchUp, which waits for what is being changed here at the same moment.
    c.onmessage = () => {
      if (showingRef.current === 'mine') void catchUp().then(() => (showingRef.current === 'mine' ? o.current.opened?.('mine') : undefined)).catch(() => {})
      else if (demoKey) void load('demo').catch(() => {})
    }
    return () => { channel.current = null; c.close() }
  }, [name, demoKey, load, catchUp, showingRef])

  const show = useCallback((s: Showing) => {
    writeJson(showingKey, s)
    // An Undo is about the one you leave: pressed later, it would be done to the other.
    for (const t of said.current.toasts) if (t.onAction) said.current.dismiss(t.id)
    void load(s).catch((e) => toast({ message: message(e), tone: 'danger' }))
  }, [load, showingKey, toast])
  const wipe = useCallback(async () => {
    if (showingRef.current === 'demo') { if (demoKey) await store.replace([demoKey], []) } else await store.replace((await store.keys()).filter((k) => k !== demoKey), [])
    channel.current?.postMessage('changed')
  }, [store, demoKey, showingRef])
  return { lib, ready, showing, change, mine, catchUp, load, show, wipe, toast, toasts }
}
/** The thing an address names: "#/album/a1" is a1. */
function named(hash: string): string {
  const id = hash.split('/')[2] ?? ''
  try { return decodeURIComponent(id) } catch { return id }
}
