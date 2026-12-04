// Makes the journal usable with no connection. Wraps the live Notion client so the
// UI keeps the same listEntries / createEntry / updateEntry interface, but:
//   • the last successful read is CACHED locally, so the journal is browsable offline;
//   • writes made offline go into an OUTBOX and sync to Notion on reconnect.
// Fixtures mode is already fully local, so it isn't wrapped — only live mode is.
//
// Two localStorage stores, keyed by databaseId so pointing the app at a different
// database can never cross-contaminate cached entries or queued writes:
//   jod_cache:<id>   — array, the raw last-synced server list
//   jod_outbox:<id>  — array of pending ops
//                      { tempId, kind, id?, entry, base?, queuedAt, blocked?, force? }
//
// Replay (sync) sorts failures the way Wanderlist's outbox does. "Not now" (offline, a
// rate limit, a server fault) stops the replay and keeps the order. "No" (Notion refused
// the write, or the page changed elsewhere since the edit began) marks that one op
// `blocked` with the reason and goes on to the next: the ops are independent — edits to
// one delight are merged into one op — so one refusal no longer holds every later write
// back, unseen, forever. Blocked ops stay on the device, shown in the app's sync banner,
// until the writer retries, keeps them as a draft, or lets Notion's copy stand.
import { wordCount } from './notion.js'
import { isTransientStatus } from './notionClient.js'

const CACHE_PREFIX = 'jod_cache:'
const OUTBOX_PREFIX = 'jod_outbox:'

// Unique even for two writes in the same millisecond (Date.now() alone collides,
// and a colliding temp id would let one sync remove another queued op).
let seq = 0
const tempId = () => `pending-${Date.now()}-${seq++}`

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore quota */ }
}

// A failed save is "offline" (queue it) when the network never answered — a true
// fetch rejection is a TypeError. A proxy Error WITH a message (bad token, DB not
// shared, 4xx) is a real error we must surface, not silently swallow.
function isOfflineError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return err instanceof TypeError || /failed to fetch|networkerror|network request failed/i.test(err?.message || '')
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false
// Worth trying again later rather than reporting as a refusal.
const isRetryable = (err) => isOfflineError(err) || isTransientStatus(err?.status)

// Lay the queued writes over a base list, tagging each touched entry `pending: true`
// so the UI can mark it "not yet synced". Creates surface under a temp id.
function applyOutbox(base, outbox) {
  const list = (base || []).map(e => ({ ...e }))
  for (const op of outbox) {
    const optimistic = { ...op.entry, pending: true, ...(op.blocked ? { blocked: true } : {}), wordCount: wordCount(op.entry?.entry) }
    if (op.kind === 'create') {
      list.unshift({ ...optimistic, id: op.tempId })
    } else {
      const idx = list.findIndex(e => e.id === op.id)
      if (idx >= 0) list[idx] = { ...optimistic, id: op.id }
      else list.unshift({ ...optimistic, id: op.id })
    }
  }
  return list
}

export function createOfflineClient(inner, { databaseId = 'default' } = {}) {
  const cacheKey = CACHE_PREFIX + databaseId
  const outboxKey = OUTBOX_PREFIX + databaseId

  const getCache = () => readJSON(cacheKey, [])
  const setCache = (list) => writeJSON(cacheKey, list)
  const getOutbox = () => readJSON(outboxKey, [])
  const setOutbox = (ops) => writeJSON(outboxKey, ops)
  const pushOp = (op) => { const q = getOutbox(); q.push(op); setOutbox(q) }
  const removeOp = (tempId) => setOutbox(getOutbox().filter(o => o.tempId !== tempId))
  const patchOp = (tempId, patch) => setOutbox(getOutbox().map(o => (o.tempId === tempId ? { ...o, ...patch } : o)))
  let lastError = null

  const client = {
    mode: 'live',
    databaseId,
    // Set by listEntries(): true when the result was served from cache (offline).
    offline: false,

    async listEntries() {
      const outbox = getOutbox()
      try {
        const fresh = await inner.listEntries()
        setCache(fresh)
        this.offline = false
        return applyOutbox(fresh, outbox)
      } catch (err) {
        if (isOfflineError(err)) {
          this.offline = true
          return applyOutbox(getCache(), outbox)
        }
        throw err // real error (bad token / DB not shared) — surface it
      }
    },

    async createEntry(entry) {
      if (!offline()) {
        try {
          const saved = await inner.createEntry(entry)
          setCache([saved, ...getCache()])
          return saved
        } catch (err) {
          if (!isRetryable(err)) throw err
        }
      }
      // Offline (or the call dropped, or Notion said "later"): queue it and hand back an
      // optimistic entry. A dropped call may still have landed; sync checks before resending.
      const id = tempId()
      pushOp({ tempId: id, kind: 'create', entry, queuedAt: Date.now() })
      return { ...entry, id, pending: true, wordCount: wordCount(entry.entry) }
    },

    async updateEntry(id, entry, opts = {}) {
      // Editing an entry that is itself still queued (a pending create, or a prior
      // pending edit): amend the queued op in place rather than stacking a second
      // op against a temp id that Notion will never know.
      const outbox = getOutbox()
      const queued = outbox.find(o => o.tempId === id || (o.kind === 'update' && o.id === id))
      // The queued op keeps the base it started from; a fresh edit clears a block, since
      // the writer has now seen and changed the text.
      if (queued) {
        setOutbox(outbox.map(o => (o.tempId === queued.tempId ? { ...o, entry, blocked: undefined, force: opts.force || o.force } : o)))
        return { ...entry, id, pending: true, wordCount: wordCount(entry.entry) }
      }
      if (!offline()) {
        try {
          const saved = await inner.updateEntry(id, entry, opts)
          setCache(getCache().map(e => (e.id === id ? saved : e)))
          return saved
        } catch (err) {
          if (!isRetryable(err)) throw err // a conflict or a refusal goes to the editor
        }
      }
      pushOp({ tempId: tempId(), kind: 'update', id, entry, base: opts.base, force: opts.force || undefined, queuedAt: Date.now() })
      return { ...entry, id, pending: true, wordCount: wordCount(entry.entry) }
    },

    hasPending() {
      return getOutbox().length > 0
    },

    // For the sync banner: how many writes wait, which Notion refused (and why), and the
    // last "not now" reason, if any.
    status() {
      const ops = getOutbox()
      return {
        pending: ops.length,
        blocked: ops.filter(o => o.blocked).map(o => ({
          tempId: o.tempId, kind: o.kind, id: o.id ?? null, entry: o.entry,
          reason: o.blocked.reason, message: o.blocked.message, remote: o.blocked.remote ?? null,
        })),
        lastError,
      }
    },

    // Take a blocked op off the outbox and hand it back (the app keeps a create's text as a
    // draft). Nothing is sent to Notion.
    withdraw(tempIdToRemove) {
      const op = getOutbox().find(o => o.tempId === tempIdToRemove) || null
      if (op) removeOp(tempIdToRemove)
      return op
    },

    // Try a blocked op again on the next sync; `force` writes over a changed page.
    unblock(tempIdToRetry, { force = false } = {}) {
      patchOp(tempIdToRetry, { blocked: undefined, ...(force ? { force: true } : {}) })
    },

    // Photo actions need a live connection outright (the upload itself is a
    // network call before any of this runs) — no offline queueing, just a
    // passthrough that keeps the local cache in step with what Notion now holds.
    async uploadPhoto(blob, filename) {
      return inner.uploadPhoto(blob, filename)
    },

    async attachPhoto(pageId, photo) {
      const page = await inner.attachPhoto(pageId, photo)
      setCache(getCache().map(e => (e.id === pageId ? page : e)))
      return page
    },

    async removePhoto(pageId) {
      const page = await inner.removePhoto(pageId)
      setCache(getCache().map(e => (e.id === pageId ? page : e)))
      return page
    },

    // Replay the outbox in order. A "not now" failure stops the replay and leaves that op,
    // plus everything after it, queued. A refusal blocks that op only (see the header).
    // Blocked ops are skipped unless `includeBlocked` (the banner's Retry). Returns how
    // many ops synced.
    async sync({ includeBlocked = false } = {}) {
      let synced = 0
      lastError = null
      for (const op of getOutbox()) {
        if (op.blocked && !includeBlocked) continue
        try {
          if (op.kind === 'create') {
            // One delight per day, and a create whose answer never came may have landed:
            // look before sending. The same text there means it did; different text means
            // another device wrote that day first, which is the writer's call, not ours.
            const there = inner.findOnDate && op.entry?.date ? await inner.findOnDate(op.entry.date) : []
            const same = there.find(e => (e.entry || '').trim() === (op.entry.entry || '').trim())
            if (!same && there.length) {
              patchOp(op.tempId, { blocked: { reason: 'date-taken', message: 'Another delight is already saved for this date.', remote: there[0] } })
              continue
            }
            if (!same) await inner.createEntry(op.entry)
          } else {
            await inner.updateEntry(op.id, op.entry, { base: op.base, force: Boolean(op.force) })
          }
          removeOp(op.tempId)
          synced++
        } catch (err) {
          if (isRetryable(err)) { lastError = err?.message || 'Offline'; break }
          patchOp(op.tempId, {
            blocked: err?.code === 'conflict'
              ? { reason: 'conflict', message: err.message, remote: err.remote ?? null }
              : { reason: 'refused', message: err?.message || 'Notion refused this change.' },
          })
        }
      }
      return synced
    },
  }
  return client
}
