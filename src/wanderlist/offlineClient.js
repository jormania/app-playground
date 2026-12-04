// Makes Wanderlist usable with no connection. Wraps the live Notion client so the UI
// keeps the same listEntries / createEntry / updateEntry interface, but:
//   • the last successful read is CACHED locally, so the backlog is browsable offline;
//   • writes made offline go into an OUTBOX and sync to Notion on reconnect.
// Fixtures mode is already fully local, so only live mode is wrapped. Ported from JoD's
// offlineClient (minus the photo passthroughs — no attachments in M1).
//
// Two localStorage stores, keyed by databaseId so pointing the app at a different
// database can never cross-contaminate cached items or queued writes.
const CACHE_PREFIX = 'wanderlist_cache:'
const OUTBOX_PREFIX = 'wanderlist_outbox:'

// Unique even for two writes in the same millisecond.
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

// A failed save is "offline" (queue it) when the network never answered — a true fetch
// rejection is a TypeError. A proxy Error WITH a message (bad token, DB not shared, 4xx)
// is a real error we must surface, not swallow.
function isOfflineError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return err instanceof TypeError || /failed to fetch|networkerror|network request failed/i.test(err?.message || '')
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

// Lay queued writes over a base list, tagging each touched item `pending: true` so the
// UI can mark it "not yet synced". Creates surface under a temp id.
function applyOutbox(base, outbox) {
  const list = (base || []).map(e => ({ ...e }))
  for (const op of outbox) {
    const optimistic = { ...op.entry, pending: true }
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

// null means "every field". Two partial edits write the union of what each changed.
function mergeFields(a, b) {
  if (!a || !b) return null
  return [...new Set([...a, ...b])]
}

export function createOfflineClient(inner, { databaseId = 'default' } = {}) {
  const cacheKey = CACHE_PREFIX + databaseId
  const outboxKey = OUTBOX_PREFIX + databaseId

  const getCache = () => readJSON(cacheKey, [])
  const setCache = (list) => writeJSON(cacheKey, list)
  const getOutbox = () => readJSON(outboxKey, [])
  const setOutbox = (ops) => writeJSON(outboxKey, ops)
  const pushOp = (op) => { const q = getOutbox(); q.push(op); setOutbox(q) }
  const removeOp = (id) => setOutbox(getOutbox().filter(o => o.tempId !== id))

  return {
    mode: 'live',
    databaseId,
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
          if (!isOfflineError(err)) throw err
        }
      }
      const id = tempId()
      pushOp({ tempId: id, kind: 'create', entry, queuedAt: Date.now() })
      return { ...entry, id, pending: true }
    },

    // `fields` (see notionClient.updateEntry) narrows the write, live or queued: a quick
    // edit made offline replays only what it changed, so it can't overwrite edits made
    // on the row elsewhere in the meantime. No `fields` (the editor) writes everything.
    async updateEntry(id, entry, fields) {
      // Editing an item still queued (a pending create or a prior pending edit): amend
      // the queued op in place rather than stacking a second op against a temp id Notion
      // will never know.
      const outbox = getOutbox()
      const queued = outbox.find(o => o.tempId === id || (o.kind === 'update' && o.id === id))
      if (queued) {
        // A create writes everything anyway; an update's field list grows to cover both
        // edits (and becomes "everything" if either was a full write).
        const amended = queued.kind === 'create'
          ? { ...queued, entry }
          : { ...queued, entry, fields: mergeFields(queued.fields, fields) }
        setOutbox(outbox.map(o => (o.tempId === queued.tempId ? amended : o)))
        return { ...entry, id, pending: true }
      }
      if (!offline()) {
        try {
          const saved = await inner.updateEntry(id, entry, fields)
          setCache(getCache().map(e => (e.id === id ? saved : e)))
          return saved
        } catch (err) {
          if (!isOfflineError(err)) throw err
        }
      }
      pushOp({ tempId: tempId(), kind: 'update', id, entry, fields: fields ?? null, queuedAt: Date.now() })
      return { ...entry, id, pending: true }
    },

    // Deleting needs Notion to answer: a delete queued offline and replayed later could
    // land after the row was edited elsewhere, with no way to show you that. The one
    // exception is an item that never reached Notion — it only exists in the outbox.
    async archiveEntry(id) {
      const outbox = getOutbox()
      const create = outbox.find(o => o.kind === 'create' && o.tempId === id)
      if (create) { removeOp(create.tempId); return }
      if (offline()) throw new Error('Deleting needs a connection — try again once you’re online.')
      await inner.archiveEntry(id)
      setOutbox(getOutbox().filter(o => !(o.kind === 'update' && o.id === id)))
      setCache(getCache().filter(e => e.id !== id))
    },

    async restoreEntry(id) {
      const saved = await inner.restoreEntry(id)
      setCache([saved, ...getCache().filter(e => e.id !== id)])
      return saved
    },

    hasPending() {
      return getOutbox().length > 0
    },

    // Photo/ticket actions need a live connection outright (the upload itself is a network
    // call before any of this runs) — no offline queueing, just a passthrough that keeps
    // the local cache in step with what Notion now holds. Same treatment as Journal of
    // Delights' photo actions.
    async uploadFile(blob, filename) {
      return inner.uploadFile(blob, filename)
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

    async setTickets(pageId, tickets) {
      const page = await inner.setTickets(pageId, tickets)
      setCache(getCache().map(e => (e.id === pageId ? page : e)))
      return page
    },

    // Replay the outbox in order. Stops at the first op that fails (offline again, or a
    // real error) and leaves it — plus everything after — queued for next time. Returns
    // how many ops synced.
    async sync() {
      let synced = 0
      for (const op of getOutbox()) {
        try {
          if (op.kind === 'create') await inner.createEntry(op.entry)
          // An op queued before field lists existed has none: a full write, as it was.
          else if (op.fields) await inner.updateEntry(op.id, op.entry, op.fields)
          else await inner.updateEntry(op.id, op.entry)
          removeOp(op.tempId)
          synced++
        } catch {
          break
        }
      }
      return synced
    },
  }
}
