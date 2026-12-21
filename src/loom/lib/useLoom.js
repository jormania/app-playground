// The store hook. Loom is local-first: the thread array is what the UI renders
// and mutates instantly (drags, swipes and typing never wait on the network);
// the active client (demo localStorage OR live Notion) is the backing store,
// written through in the background.
//
// The write rules (LOOM_AUDIT.md P0-1…P0-3, P0-7, P1-4, P1-8):
//   • A thread being created has a temporary id. Edits made before the create
//     lands are held and sent the moment it does; a delete made before it lands
//     archives the new page as soon as it exists. Nothing typed is ever dropped,
//     and nothing deleted comes back on reload.
//   • A failed write puts back only the fields it changed, and only if they
//     still hold the value it wrote — a later edit that succeeded is never undone.
//   • In live mode, a write that fails for a "not now" reason (offline, 429,
//     5xx after the queue's retries) is kept: it stays on screen and waits in
//     the outbox, replayed in order when the connection returns. The last board
//     seen is cached, so an offline launch still opens on your week.
//   • Returning to the tab after a minute re-reads the board and merges it,
//     keeping anything still on its way to Notion.
//
// `threadsRef` is the synchronous source of truth; React state mirrors it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { getClient, isLive, getDatabaseId } from './store.js'
import { isNotNow, describeError } from './errors.js'
import { loadCache, saveCache, loadOutbox, saveOutbox, enqueueOp, overlay, renameInOps } from './outbox.js'

let tmpSeq = 0
const tempId = () => `tmp-${Date.now().toString(36)}-${tmpSeq++}`
export const isTemp = id => typeof id === 'string' && id.startsWith('tmp-')

const REFRESH_AFTER_MS = 60_000
// Notion's query can lag a write by a few seconds; a row written this recently
// is kept as it is on screen when a refresh doesn't show it yet.
const SETTLE_MS = 30_000
const FIELDS = ['title', 'skein', 'day', 'order', 'done']

function pick(obj, keys) {
  const out = {}
  for (const k of keys) out[k] = obj ? obj[k] : undefined
  return out
}

export function useLoom({ onNotice } = {}) {
  // Good news (an offline queue that has landed) goes to the caller's toast;
  // errors keep the banner. Held in a ref so a new callback isn't a new flush.
  const noticeRef = useRef(onNotice)
  noticeRef.current = onNotice
  const [threads, setThreads] = useState([])
  const [status, setStatus] = useState('loading') // 'loading' | 'ready' | 'error'
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(null)
  const [offline, setOffline] = useState(false)
  const [queued, setQueued] = useState(0)
  const [saving, setSaving] = useState(0)
  const [syncedAt, setSyncedAt] = useState(null)

  const threadsRef = useRef([])
  const clientRef = useRef(null)
  const liveRef = useRef(false)
  const dbRef = useRef('')
  const mountedRef = useRef(true)
  const creates = useRef(new Map()) // tmp id → { patches, deleted, waiters }
  const idMap = useRef(new Map())   // tmp id → real id, once created
  const inflight = useRef(new Map()) // id → writes on their way
  const removing = useRef(new Set())
  const outboxRef = useRef([])
  const flushing = useRef(false)
  const syncedAtRef = useRef(0)
  const touched = useRef(new Map()) // id → when this device last wrote it
  const touch = useCallback(id => { touched.current.set(id, Date.now()) }, [])

  const apply = useCallback((fn) => {
    const next = fn(threadsRef.current)
    threadsRef.current = next
    if (mountedRef.current) setThreads(next)
  }, [])

  const flash = useCallback((msg) => {
    if (!mountedRef.current) return
    setError(msg)
    const shown = msg
    setTimeout(() => { if (mountedRef.current) setError(cur => (cur === shown ? '' : cur)) }, 4200)
  }, [])

  const bump = useCallback((id, delta) => {
    const n = (inflight.current.get(id) || 0) + delta
    if (n <= 0) inflight.current.delete(id)
    else inflight.current.set(id, n)
    let total = 0
    for (const v of inflight.current.values()) total += v
    if (mountedRef.current) setSaving(total + creates.current.size)
  }, [])

  const setOutbox = useCallback((ops) => {
    outboxRef.current = ops
    if (liveRef.current) saveOutbox(dbRef.current, ops)
    if (mountedRef.current) setQueued(ops.length)
  }, [])

  const queue = useCallback((op) => {
    setOutbox(enqueueOp(outboxRef.current, op))
    if (mountedRef.current) setOffline(true)
  }, [setOutbox])

  const resolveId = useCallback(id => idMap.current.get(id) || id, [])
  const queuedCreate = useCallback(tmp => outboxRef.current.some(o => o.kind === 'create' && o.tmp === tmp), [])

  // Keep the field-level promise: put back only what this write changed, and
  // only where the value on screen is still the one it wrote.
  const revertFields = useCallback((id, patch, before) => {
    apply(cur => cur.map(t => {
      if (t.id !== id) return t
      const next = { ...t }
      for (const k of Object.keys(patch)) if (next[k] === patch[k]) next[k] = before[k]
      return next
    }))
  }, [apply])

  const clearPending = useCallback((id) => {
    if (inflight.current.get(id)) return
    apply(cur => cur.map(t => {
      if (t.id !== id || !('pending' in t)) return t
      const { pending: _p, ...rest } = t
      return rest
    }))
  }, [apply])

  const writePatch = useCallback(async (id, patch, before) => {
    bump(id, 1)
    try {
      await clientRef.current.updateThread(id, patch)
      touch(id)
      bump(id, -1)
      clearPending(id)
      return true
    } catch (err) {
      bump(id, -1)
      if (!mountedRef.current) return false
      if (liveRef.current && isNotNow(err)) {
        queue({ kind: 'patch', id, patch })
        return true
      }
      revertFields(id, patch, before)
      clearPending(id)
      flash(liveRef.current ? describeError(err) : (err?.message || 'Couldn’t save that change.'))
      return false
    }
  }, [bump, touch, clearPending, queue, revertFields, flash])

  // A create landed (live, demo, or replayed from the outbox).
  // `shown` holds edits already queued behind the create (made while a replay
  // was on the wire): they stay on screen until their own op is sent.
  const onCreated = useCallback(async (tmp, saved, shown = {}) => {
    const entry = creates.current.get(tmp) || { patches: {}, deleted: false, waiters: [] }
    creates.current.delete(tmp)
    idMap.current.set(tmp, saved.id)
    touch(saved.id)
    bump(tmp, 0)
    if (entry.deleted) {
      // Deleted while on its way: archive the page that now exists.
      let ok = false
      try { await clientRef.current.removeThread(saved.id); ok = true } catch (err) {
        if (liveRef.current && isNotNow(err)) { queue({ kind: 'remove', id: saved.id }); ok = true }
      }
      entry.waiters.forEach(w => w(ok ? { ok: true, id: saved.id } : { ok: false }))
      return
    }
    const patches = entry.patches
    const has = Object.keys(patches).length > 0
    const waiting = Object.keys(shown).length > 0
    apply(cur => cur.map(t => (t.id === tmp ? { ...saved, ...shown, ...patches, pending: has || waiting } : t)))
    if (has) await writePatch(saved.id, patches, pick(saved, Object.keys(patches)))
  }, [apply, bump, touch, queue, writePatch])

  // ── Outbox replay (live) ────────────────────────────────────────────────────
  const flushOutbox = useCallback(async () => {
    if (!liveRef.current || flushing.current || outboxRef.current.length === 0) return
    flushing.current = true
    let refused = false
    let sent = 0
    // The op on the wire is marked busy (outbox.js) and removed by that mark
    // afterwards, never by position: edits made while it was in flight queue
    // behind it and survive.
    const dropBusy = () => outboxRef.current.filter(o => !o.busy)
    const unbusy = () => outboxRef.current.map(o => {
      if (!o.busy) return o
      const { busy: _b, ...rest } = o
      return rest
    })
    try {
      while (outboxRef.current.length > 0) {
        const op = { ...outboxRef.current[0], busy: true }
        setOutbox([op, ...outboxRef.current.slice(1)])
        const client = clientRef.current
        try {
          if (op.kind === 'create') {
            const first = op.sent || op.thread
            let found = null
            try { found = await client.findCreated?.({ title: first.title, day: first.day || null, since: op.at }) } catch { found = null }
            const saved = found || await client.createThread(op.thread)
            setOutbox(renameInOps(dropBusy(), op.tmp, saved.id))
            if (!creates.current.has(op.tmp)) creates.current.set(op.tmp, { patches: {}, deleted: false, waiters: [] })
            if (found) {
              // An earlier attempt landed after all: adopt it, then bring any
              // field edited since up to date rather than creating a twin.
              const entry = creates.current.get(op.tmp)
              for (const k of FIELDS) {
                if (k in op.thread && op.thread[k] !== found[k]) entry.patches[k] = op.thread[k]
              }
            }
            const shown = Object.assign({}, ...outboxRef.current.filter(o => o.kind === 'patch' && o.id === saved.id).map(o => o.patch))
            await onCreated(op.tmp, saved, shown)
            sent++
            continue
          }
          if (op.kind === 'patch') { await client.updateThread(resolveId(op.id), op.patch); touch(resolveId(op.id)) }
          else if (op.kind === 'remove') await client.removeThread(resolveId(op.id))
          setOutbox(dropBusy())
          sent++
          if (op.kind === 'patch') clearPending(resolveId(op.id))
        } catch (err) {
          if (isNotNow(err)) { setOutbox(unbusy()); if (mountedRef.current) setOffline(true); return }
          // Refused for good: drop it, say so, and re-read the board after.
          setOutbox(dropBusy())
          refused = true
          flash(`A change made offline couldn’t be saved: ${describeError(err)}`)
        }
      }
      if (mountedRef.current) {
        setOffline(false)
        if (sent > 0) noticeRef.current?.(`Back online — ${sent} ${sent === 1 ? 'change' : 'changes'} saved to Notion`)
      }
    } finally {
      flushing.current = false
    }
    return refused
  }, [setOutbox, onCreated, resolveId, touch, clearPending, flash])

  // ── Loading and refreshing ──────────────────────────────────────────────────
  const markSynced = useCallback(() => {
    syncedAtRef.current = Date.now()
    if (mountedRef.current) setSyncedAt(syncedAtRef.current)
  }, [])

  // Fresh client each load so just-saved Settings take effect without a reload.
  const load = useCallback(async () => {
    setStatus('loading')
    setError('')
    setLoadError(null)
    const client = getClient()
    clientRef.current = client
    liveRef.current = isLive()
    dbRef.current = liveRef.current ? getDatabaseId() : ''
    creates.current = new Map()
    idMap.current = new Map()
    const ops = liveRef.current ? loadOutbox(dbRef.current) : []
    outboxRef.current = ops
    setQueued(ops.length)
    for (const op of ops) if (op.kind === 'create') creates.current.set(op.tmp, { patches: {}, deleted: false, waiters: [] })
    try {
      if (ops.length) await flushOutbox()
      const list = await client.listThreads()
      if (!mountedRef.current) return
      apply(() => overlay(list, outboxRef.current))
      setOffline(outboxRef.current.length > 0)
      setStatus('ready')
      markSynced()
    } catch (err) {
      if (!mountedRef.current) return
      if (liveRef.current && isNotNow(err)) {
        const cached = loadCache(dbRef.current)
        if (cached) {
          apply(() => overlay(cached, outboxRef.current))
          setOffline(true)
          setStatus('ready')
          flash('Offline — showing your board as it was last seen. Changes will sync when you’re back.')
          return
        }
      }
      setLoadError(err || null)
      setError(liveRef.current ? describeError(err) : (err?.message || 'Could not reach the loom.'))
      setStatus('error')
    }
  }, [apply, flushOutbox, flash, markSynced])

  // Re-read the board and merge: anything still on its way keeps its local copy.
  const refresh = useCallback(async () => {
    if (!liveRef.current || status !== 'ready') return
    if (outboxRef.current.length) {
      const refused = await flushOutbox()
      if (outboxRef.current.length && !refused) return // still offline
    }
    try {
      const list = await clientRef.current.listThreads()
      if (!mountedRef.current) return
      apply(cur => {
        const now = Date.now()
        const recent = id => now - (touched.current.get(id) || 0) < SETTLE_MS
        const keep = cur.filter(t => isTemp(t.id) || t.pending || inflight.current.get(t.id) || recent(t.id))
        const keepIds = new Set(keep.map(t => t.id))
        const fresh = list.filter(t => !keepIds.has(t.id) && !removing.current.has(t.id))
        return overlay([...fresh, ...keep], outboxRef.current)
      })
      setOffline(outboxRef.current.length > 0)
      markSynced()
    } catch (err) {
      if (isNotNow(err) && mountedRef.current) setOffline(true)
    }
  }, [status, flushOutbox, apply, markSynced])

  useEffect(() => {
    mountedRef.current = true
    load()
    return () => { mountedRef.current = false }
  }, [load])

  // Cache the board (live only) whenever it settles, for offline launches.
  useEffect(() => {
    // A row whose create is still on the wire is left out: if the tab closes
    // now, it has no outbox entry to bring it back, and edits made to it on an
    // offline relaunch would be sent to an id Notion never issued. If the
    // create did land, the next load shows it.
    if (status === 'ready' && liveRef.current) {
      saveCache(dbRef.current, threads.filter(t => !isTemp(t.id) || queuedCreate(t.id)))
    }
  }, [threads, status, queuedCreate])

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible' && Date.now() - syncedAtRef.current > REFRESH_AFTER_MS) refresh()
    }
    function onOnline() { refresh() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [refresh])

  // ── Mutations ───────────────────────────────────────────────────────────────

  // `thread` carries title/skein/day/order/done; id is assigned here.
  const addThread = useCallback((thread) => {
    const tmp = tempId()
    const fields = { skein: null, day: null, order: 0, done: false, ...pick(thread, FIELDS.filter(k => k in thread)) }
    apply(cur => [...cur, { ...fields, id: tmp, pending: true }])
    creates.current.set(tmp, { patches: {}, deleted: false, waiters: [] })
    bump(tmp, 0)
    ;(async () => {
      try {
        const saved = await clientRef.current.createThread(fields)
        if (!mountedRef.current) return
        await onCreated(tmp, saved)
      } catch (err) {
        if (!mountedRef.current) return
        const entry = creates.current.get(tmp)
        if (liveRef.current && isNotNow(err)) {
          if (entry?.deleted) { creates.current.delete(tmp); entry.waiters.forEach(w => w({ ok: false, discarded: true })); return }
          queue({ kind: 'create', tmp, thread: { ...fields, ...(entry?.patches || {}) }, sent: fields, at: new Date(Date.now() - 60_000).toISOString() })
          if (entry) entry.patches = {}
          return
        }
        creates.current.delete(tmp)
        bump(tmp, 0)
        entry?.waiters.forEach(w => w({ ok: false, discarded: true }))
        apply(cur => cur.filter(t => t.id !== tmp))
        flash(liveRef.current ? describeError(err) : (err?.message || 'That thread didn’t take — try again.'))
      }
    })()
    return tmp
  }, [apply, bump, onCreated, queue, flash])

  const patchThread = useCallback((rawId, patch) => {
    const id = resolveId(rawId)
    const cur = threadsRef.current.find(t => t.id === id)
    if (!cur) return
    const before = pick(cur, Object.keys(patch))
    apply(list => list.map(t => (t.id === id ? { ...t, ...patch } : t)))
    if (creates.current.has(id)) {
      if (queuedCreate(id)) setOutbox(enqueueOp(outboxRef.current, { kind: 'patch', id, patch }))
      else {
        const entry = creates.current.get(id)
        entry.patches = { ...entry.patches, ...patch }
      }
      return
    }
    apply(list => list.map(t => (t.id === id ? { ...t, pending: true } : t)))
    writePatch(id, patch, before)
  }, [resolveId, apply, queuedCreate, setOutbox, writePatch])

  // Resolves to { ok, id } once the delete has landed (or is safely queued);
  // `queued` marks an offline delete still in the outbox, `discarded` a thread
  // that never reached Notion at all. The undo toast reads these (App.jsx).
  const removeThread = useCallback((rawId) => {
    const id = resolveId(rawId)
    const row = threadsRef.current.find(t => t.id === id)
    apply(cur => cur.filter(t => t.id !== id))
    if (creates.current.has(id)) {
      const entry = creates.current.get(id)
      if (queuedCreate(id)) {
        setOutbox(enqueueOp(outboxRef.current, { kind: 'remove', id }))
        creates.current.delete(id)
        bump(id, 0)
        return Promise.resolve({ ok: true, discarded: true, id })
      }
      entry.deleted = true
      return new Promise(res => entry.waiters.push(res))
    }
    removing.current.add(id)
    bump(id, 1)
    return (async () => {
      try {
        await clientRef.current.removeThread(id)
        return { ok: true, id }
      } catch (err) {
        if (liveRef.current && isNotNow(err)) {
          queue({ kind: 'remove', id })
          return { ok: true, id, queued: true }
        }
        if (mountedRef.current && row) {
          apply(cur => [...cur, row])
          flash(liveRef.current ? describeError(err) : (err?.message || 'Couldn’t unravel that one.'))
        }
        return { ok: false }
      } finally {
        removing.current.delete(id)
        bump(id, -1)
      }
    })()
  }, [resolveId, apply, queuedCreate, setOutbox, bump, queue, flash])

  // Undo of a delete that is still waiting in the outbox: take the delete back.
  // Returns false when the delete has already been sent (or is on the wire),
  // so the caller restores the row from the trash instead (App.jsx).
  const unremove = useCallback((row) => {
    const waiting = outboxRef.current.some(o => o.kind === 'remove' && o.id === row.id && !o.busy)
    if (!waiting) return false
    setOutbox(outboxRef.current.filter(o => !(o.kind === 'remove' && o.id === row.id)))
    apply(cur => (cur.some(t => t.id === row.id) ? cur : [...cur, { ...row, pending: false }]))
    if (outboxRef.current.length === 0 && mountedRef.current) setOffline(false)
    return true
  }, [setOutbox, apply])

  // The trash, read on demand (the Trash modal asks when it opens). A client
  // without one answers with an empty list rather than failing.
  const listTrashed = useCallback(async () => {
    const client = clientRef.current
    if (!client || typeof client.listTrashed !== 'function') return []
    return client.listTrashed()
  }, [])

  // Bring a thread back from the trash, keeping its own id. The restore itself
  // is the success: if the follow-up rank write fails, the thread stays back on
  // the board at its old rank (only that field is put back). Resolves true on
  // success; on failure the row is withdrawn and a toast says why.
  const restoreThread = useCallback(async (thread, order) => {
    const back = { ...thread, pending: true }
    delete back.trashedAt
    apply(cur => [...cur.filter(t => t.id !== thread.id), back])
    let saved
    try {
      saved = await clientRef.current.restoreThread(thread.id)
    } catch (err) {
      if (mountedRef.current) {
        apply(cur => cur.filter(t => t.id !== thread.id))
        flash(liveRef.current && isNotNow(err)
          ? 'Restoring needs a connection — try again when you’re online.'
          : (err?.message || 'Couldn’t bring that one back.'))
      }
      return false
    }
    const final = { ...saved, pending: false }
    apply(cur => cur.map(t => (t.id === thread.id ? final : t)))
    if (typeof order === 'number' && order !== saved.order) {
      apply(cur => cur.map(t => (t.id === thread.id ? { ...t, order, pending: true } : t)))
      await writePatch(thread.id, { order }, { order: saved.order })
    }
    return true
  }, [apply, flash, writePatch])

  const toggleWoven = useCallback((id, done) => patchThread(id, { done }), [patchThread])

  return {
    threads,
    status,
    error,
    loadError,
    mode: isLive() ? 'live' : 'demo',
    offline,
    queued,
    saving,
    syncedAt,
    addThread,
    patchThread,
    removeThread,
    unremove,
    toggleWoven,
    listTrashed,
    restoreThread,
    refresh,
    reload: load,
    dismissError: () => setError(''),
    getClient: () => clientRef.current,
  }
}
