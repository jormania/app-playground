// Makes Wanderlist usable with no connection. Wraps the live Notion client so the UI
// keeps the same listEntries / createEntry / updateEntry interface, but:
//   • the last successful read is CACHED locally, so the backlog is browsable offline;
//   • writes made offline go into an OUTBOX and sync to Notion on reconnect.
// Fixtures mode is already fully local, so only live mode is wrapped. Ported from JoD's
// offlineClient, then hardened (WANDERLIST.md, "Offline sync"):
//
//   • Every failure is CLASSIFIED (classifyError). A network failure, a rate limit or a
//     Notion 5xx is transient: the op stays queued and is retried later, with backoff.
//     A refused token, a database or page that isn't shared, or a change Notion rejects
//     is permanent: retrying can't fix it, so the op is marked `blocked`, kept, and left
//     for you to retry (after fixing the cause) or discard. Nothing is ever dropped
//     because a sync failed.
//   • sync() works op by op. Each success is removed from the outbox on its own, so an
//     interruption halfway never loses or replays the ones already done; a transient
//     failure stops the run (the connection is likely gone), a permanent one only skips
//     that op.
//   • A create whose request may have reached Notion (the network failed AFTER sending)
//     is checked for before it is replayed — see `ambiguous` below — so a timeout can't
//     turn into a duplicate row.
//   • Writing the outbox is CHECKED. If this device can't store a change (quota, private
//     mode, storage blocked), the write throws OfflineStorageError rather than telling
//     you it was saved on the device.
//
// Two localStorage stores, keyed by databaseId so pointing the app at a different
// database can never cross-contaminate cached items or queued writes. The key names and
// op shape are unchanged; ops gain optional fields (attempts, lastError, blocked,
// ambiguous, nextRetryAt) that older ops simply lack.
const CACHE_PREFIX = 'wanderlist_cache:'
const OUTBOX_PREFIX = 'wanderlist_outbox:'
// A copy of an outbox that couldn't be parsed, kept so a corrupted store is never
// silently overwritten by the next queued change.
const CORRUPT_PREFIX = 'wanderlist_outbox_corrupt:'

// Unique even for two writes in the same millisecond.
let seq = 0
const tempId = () => `pending-${Date.now()}-${seq++}`

export const isTempId = (id) => typeof id === 'string' && id.startsWith('pending-')

export class OfflineStorageError extends Error {
  constructor(message = 'This device couldn’t store the change (storage is full or blocked), so it was NOT saved. Free up space or leave private browsing, then try again.') {
    super(message)
    this.name = 'OfflineStorageError'
    this.storage = true
  }
}

function storageAvailable() {
  try { return typeof localStorage !== 'undefined' && localStorage !== null } catch { return false }
}

// { value, corrupt, raw }: a missing key is the fallback; an unreadable one is reported
// as corrupt (with its raw text) rather than quietly read as empty.
function readStore(key, fallback) {
  if (!storageAvailable()) return { value: fallback, corrupt: false, unavailable: true }
  let raw
  try { raw = localStorage.getItem(key) } catch { return { value: fallback, corrupt: false, unavailable: true } }
  if (raw == null || raw === '') return { value: fallback, corrupt: false }
  try {
    return { value: JSON.parse(raw), corrupt: false }
  } catch {
    return { value: fallback, corrupt: true, raw }
  }
}

function writeStore(key, value) {
  if (!storageAvailable()) return false
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

// ── Error classification ─────────────────────────────────────────────────────
// Kinds and whether a retry can help. The relay (shared/notionClient.ts) puts Notion's
// HTTP status on the Error; a fetch that never got an answer is a TypeError with none.
export const ERROR_KINDS = {
  network: { transient: true, message: 'Couldn’t reach Notion. Your changes are safe on this device and will sync when the connection is back.' },
  rateLimited: { transient: true, message: 'Notion asked us to slow down. Your changes are kept and will sync shortly.' },
  server: { transient: true, message: 'Notion had a problem on its side. Your changes are kept — they’ll sync on the next try.' },
  auth: { transient: false, message: 'Notion refused the token. Check it in Settings, then retry.' },
  permission: { transient: false, message: 'Notion can’t find this database or entry — it may not be shared with your integration, or the entry was deleted in Notion. Fix that, then retry, or discard the change.' },
  validation: { transient: false, message: 'Notion rejected this change. Edit the entry and save it again, or discard the change.' },
  storage: { transient: false, message: new OfflineStorageError().message },
}

export function classifyError(err) {
  if (err?.storage) return 'storage'
  const status = err?.status
  if (typeof status === 'number') {
    if (status === 401) return 'auth'
    if (status === 403 || status === 404) return 'permission'
    if (status === 429) return 'rateLimited'
    if (status === 409 || status === 408 || status >= 500) return 'server'
    if (status >= 400) return 'validation'
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'network'
  if (err instanceof TypeError || /failed to fetch|networkerror|network request failed|load failed|timed? ?out/i.test(err?.message || '')) return 'network'
  // An Error with no status that isn't a fetch failure came from our own code or the
  // relay's validation — replaying the same input gives the same answer.
  return 'validation'
}

export const isTransient = (kind) => Boolean(ERROR_KINDS[kind]?.transient)

// Back-compat name for the read/save paths: "the network never answered".
function isOfflineError(err) {
  return classifyError(err) === 'network'
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

// Retry spacing for transient failures: 15s, 30s, 1m, 2m … capped at 10 minutes. Only
// automatic syncs honour it; reconnecting and a manual Retry go straight away.
export function backoffMs(attempts) {
  return Math.min(15_000 * 2 ** Math.max(0, attempts - 1), 10 * 60_000)
}

// An op's partial write, applied over the freshest copy of the entry: fields it didn't
// touch keep the server's (possibly newer — Radar-B, Claude) values instead of this
// tab's stale snapshot. Planned time rides with the planned date.
function overlay(base, op) {
  if (!op.fields) return { ...op.entry }
  const out = { ...base }
  for (const f of op.fields) out[f] = op.entry[f]
  return out
}

// Lay queued writes over a base list, tagging each touched item `pending: true` so the
// UI can mark it "not yet synced" (and `syncError` when its op is blocked). Creates
// surface under their temp id.
function applyOutbox(base, outbox) {
  const list = (base || []).map(e => ({ ...e }))
  for (const op of outbox) {
    const flags = { pending: true, ...(op.blocked ? { syncError: op.lastError?.message || ERROR_KINDS.validation.message } : {}) }
    if (op.kind === 'create') {
      list.unshift({ ...op.entry, ...flags, id: op.tempId })
    } else {
      const idx = list.findIndex(e => e.id === op.id)
      if (idx >= 0) list[idx] = { ...overlay(list[idx], op), ...flags, id: op.id }
      else list.unshift({ ...op.entry, ...flags, id: op.id })
    }
  }
  return list
}

// null means "every field". Two partial edits write the union of what each changed.
function mergeFields(a, b) {
  if (!a || !b) return null
  return [...new Set([...a, ...b])]
}

// One sync at a time per database, across every client instance (getClient() builds a
// fresh wrapper on each call): reconnecting, a focus refresh and a Retry tap arriving
// together share one run instead of replaying the same ops in parallel.
const inFlight = new Map()
// Creates deleted here while their request was out: the row Notion makes of one is taken back out.
const deletedInFlight = new Set()

export function createOfflineClient(inner, { databaseId = 'default', now = () => Date.now() } = {}) {
  const cacheKey = CACHE_PREFIX + databaseId
  const outboxKey = OUTBOX_PREFIX + databaseId

  // Set when the outbox could not be read or written; surfaced by status().
  let storageProblem = null

  const getCache = () => {
    const r = readStore(cacheKey, [])
    return Array.isArray(r.value) ? r.value : []
  }
  // The cache is a convenience copy of Notion; failing to update it is reported, never
  // fatal. A stale cache only affects what you'd see offline.
  const setCache = (list) => {
    if (!writeStore(cacheKey, list)) storageProblem = storageProblem || 'cache'
  }

  const getOutbox = () => {
    const r = readStore(outboxKey, [])
    if (r.corrupt) {
      // Keep the unreadable text where nothing will overwrite it, once, then carry on
      // with an empty queue. Never delete it.
      const backup = CORRUPT_PREFIX + databaseId
      if (readStore(backup, null).value == null) {
        try { localStorage.setItem(backup, r.raw) } catch { /* nothing more we can do */ }
      }
      storageProblem = 'corrupt'
      return []
    }
    if (r.unavailable) storageProblem = storageProblem || 'unavailable'
    return Array.isArray(r.value) ? r.value.filter(o => o && typeof o === 'object' && o.kind) : []
  }
  // Throws when the change can't be persisted: the caller must not report it as saved.
  const setOutbox = (ops) => {
    if (!writeStore(outboxKey, ops)) {
      storageProblem = 'outbox'
      throw new OfflineStorageError()
    }
  }
  const pushOp = (op) => { const q = getOutbox(); q.push(op); setOutbox(q) }
  const replaceOp = (id, next) => setOutbox(getOutbox().map(o => (o.tempId === id ? next : o)))
  const removeOp = (id) => setOutbox(getOutbox().filter(o => o.tempId !== id))

  const failure = (err) => {
    const kind = classifyError(err)
    const detail = err?.message && !isTransient(kind) && kind !== 'storage' ? ` (${err.message})` : ''
    return { kind, status: err?.status ?? null, message: `${ERROR_KINDS[kind].message}${detail}`, at: now() }
  }

  // Did a create whose answer was lost actually land? Looks for a row with the same Name
  // created since the first attempt. Needs `findCreated` on the inner client; without
  // it (or if the lookup itself fails) the create is replayed as before.
  async function alreadyCreated(op) {
    if (!op.ambiguous || typeof inner.findCreated !== 'function') return null
    try {
      // By the name it was sent with: it may have been renamed here since.
      return await inner.findCreated({ ...op.entry, name: op.sentName ?? op.entry.name }, op.firstAttemptAt ?? op.queuedAt)
    } catch {
      return null
    }
  }

  async function runSync({ force, includeBlocked }) {
    const result = { synced: 0, failed: 0, blocked: 0, remaining: 0, error: null, created: {} }
    const queue = getOutbox()
    for (const snapshot of queue) {
      // Re-read each op: an edit made while this run was in flight amends it in place.
      const op = getOutbox().find(o => o.tempId === snapshot.tempId)
      if (!op) continue
      if (op.blocked && !includeBlocked) { result.blocked++; continue }
      if (!force && op.nextRetryAt && op.nextRetryAt > now()) continue
      try {
        let saved
        if (op.kind === 'create') {
          saved = await alreadyCreated(op)
          if (!saved) {
            // From here a network failure is ambiguous: Notion may have the row.
            replaceOp(op.tempId, { ...op, ambiguous: true, amended: false, sentName: op.entry.name, firstAttemptAt: op.firstAttemptAt ?? now() })
            saved = await inner.createEntry(op.entry)
          }
          result.created[op.tempId] = saved?.id
        } else if (op.fields) {
          saved = await inner.updateEntry(op.id, op.entry, op.fields)
        } else {
          // An op queued before field lists existed has none: a full write, as it was.
          saved = await inner.updateEntry(op.id, op.entry)
        }
        // Edited again while it was out (or, for a create whose answer was lost, since it was sent): what went is
        // not all there is, so the rest goes next, as an update once the row exists.
        const left = getOutbox().find(o => o.tempId === op.tempId)
        const more = left && (op.kind === 'create'
          ? left.amended
          : JSON.stringify([left.entry, left.fields]) !== JSON.stringify([op.entry, op.fields]))
        if (more && saved?.id) {
          const rest = { ...left, kind: 'update', id: saved.id, fields: op.kind === 'create' ? null : left.fields, ambiguous: false, amended: false }
          replaceOp(op.tempId, rest)
          queue.push(rest)
        } else removeOp(op.tempId)
        if (deletedInFlight.delete(op.tempId) && saved?.id) {
          await inner.archiveEntry(saved.id)
          continue
        }
        result.synced++
        if (saved?.id) {
          setCache(op.kind === 'create'
            ? [saved, ...getCache().filter(e => e.id !== saved.id)]
            : getCache().map(e => (e.id === saved.id ? saved : e)))
        }
      } catch (err) {
        if (err?.storage) { result.error = failure(err); break }
        const info = failure(err)
        const current = getOutbox().find(o => o.tempId === op.tempId) || op
        const attempts = (current.attempts || 0) + 1
        if (isTransient(info.kind)) {
          try { replaceOp(op.tempId, { ...current, attempts, lastError: info, nextRetryAt: now() + backoffMs(attempts) }) } catch { /* op is still queued as it was */ }
          result.failed++
          result.error = info
          break // the connection (or Notion) is down: the rest would fail the same way
        }
        try { replaceOp(op.tempId, { ...current, attempts, lastError: info, blocked: true }) } catch { /* still queued */ }
        result.blocked++
        result.error = result.error && isTransient(result.error.kind) ? result.error : info
      }
    }
    result.remaining = getOutbox().length
    return result
  }

  return {
    mode: 'live',
    databaseId,
    offline: false,

    /** What was last read, with what is still waiting to be sent: to open on while the list is read again. */
    cached() { return applyOutbox(getCache(), getOutbox()) },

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
      let ambiguous = false
      if (!offline()) {
        try {
          const saved = await inner.createEntry(entry)
          setCache([saved, ...getCache()])
          return saved
        } catch (err) {
          if (!isOfflineError(err)) throw err
          // The request went out; we don't know whether Notion made the row.
          ambiguous = true
        }
      }
      const id = tempId()
      const at = now()
      pushOp({ tempId: id, kind: 'create', entry, queuedAt: at, ...(ambiguous ? { ambiguous: true, sentName: entry.name, firstAttemptAt: at } : {}) })
      return { ...entry, id, pending: true }
    },

    // `fields` (see notionClient.updateEntry) narrows the write, live or queued: a quick
    // edit made offline replays only what it changed, so it can't overwrite edits made
    // on the row elsewhere in the meantime. No `fields` (the editor) writes everything.
    async updateEntry(id, entry, fields) {
      // Editing an item still queued (a pending create or a prior pending edit): amend
      // the queued op in place rather than stacking a second op against a temp id Notion
      // will never know. A new edit also clears a blocked op's error: you've changed
      // what will be sent, so it's worth trying again.
      const outbox = getOutbox()
      const queued = outbox.find(o => o.tempId === id || (o.kind === 'update' && o.id === id))
      if (queued) {
        const base = { ...queued, blocked: false, lastError: null, attempts: 0, nextRetryAt: null }
        // A create writes everything anyway; an update's field list grows to cover both
        // edits (and becomes "everything" if either was a full write).
        // (A create's entry never carries the temp id the UI knows it by.)
        const { id: _tempId, ...createEntry } = entry
        void _tempId
        const amended = queued.kind === 'create'
          ? { ...base, entry: createEntry, amended: Boolean(queued.ambiguous) }
          : { ...base, entry, fields: mergeFields(queued.fields, fields) }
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
      pushOp({ tempId: tempId(), kind: 'update', id, entry, fields: fields ?? null, queuedAt: now() })
      return { ...entry, id, pending: true }
    },

    // Deleting needs Notion to answer: a delete queued offline and replayed later could
    // land after the row was edited elsewhere, with no way to show you that. The one
    // exception is an item that never reached Notion — it only exists in the outbox.
    async archiveEntry(id) {
      const outbox = getOutbox()
      const create = outbox.find(o => o.kind === 'create' && o.tempId === id)
      if (create) {
        // A create that may already be in Notion can't be "un-queued" safely: the row
        // could exist. Ask for a connection, same as any synced item.
        if (create.ambiguous) {
          if (offline()) throw new Error('This item may already be in Notion — deleting it needs a connection.')
          const landed = await alreadyCreated(create)
          if (landed?.id) {
            await inner.archiveEntry(landed.id)
            setCache(getCache().filter(e => e.id !== landed.id))
          }
        }
        if (create.ambiguous && inFlight.has(outboxKey)) deletedInFlight.add(create.tempId)
        removeOp(create.tempId)
        return
      }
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

    // What the sync banner needs: how many changes wait, how many are blocked and why,
    // and whether this device's storage is misbehaving.
    status() {
      const ops = getOutbox()
      const blocked = ops.filter(o => o.blocked)
      const last = ops.filter(o => o.lastError).sort((a, b) => (b.lastError.at || 0) - (a.lastError.at || 0))[0]
      return {
        pending: ops.length,
        blocked: blocked.length,
        lastError: last?.lastError ?? null,
        blockedOps: blocked.map(o => ({ tempId: o.tempId, kind: o.kind, id: o.id ?? null, name: o.entry?.name || 'Untitled', error: o.lastError })),
        storageProblem,
      }
    },

    // Give up on one blocked change (the user chose to, from the sync banner). The only
    // way a queued change is ever dropped.
    discardOp(id) {
      removeOp(id)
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

    // Replay the outbox in order, op by op (see the header). Options:
    //   force          — ignore the backoff (reconnecting, a manual Retry)
    //   includeBlocked — also retry ops a permanent error parked (manual Retry only)
    // Returns { synced, failed, blocked, remaining, error, created: {tempId: realId} }.
    async sync({ force = false, includeBlocked = false } = {}) {
      const key = outboxKey
      if (inFlight.has(key)) return inFlight.get(key)
      const run = runSync({ force, includeBlocked }).finally(() => inFlight.delete(key))
      inFlight.set(key, run)
      return run
    },
  }
}
