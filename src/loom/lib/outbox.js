// Live mode's offline memory: the last board seen (so an offline launch still
// opens on your week) and the outbox of writes waiting for a connection. Both
// are keyed by database id, so switching databases never replays one board's
// writes onto another. Demo mode needs neither: the demo store IS local.
//
// Outbox ops, replayed in order by useLoom:
//   { kind: 'create', tmp, thread, sent, at } — `sent` is the thread as first
//                                             sent and `at` its time, so the replay
//                                             can ask Notion whether that attempt
//                                             landed after all
//   { kind: 'patch',  id, patch }
//   { kind: 'remove', id }
// An op being replayed carries `busy: true`. Nothing is folded into a busy op
// (its request is already on the wire), so a change made meanwhile queues
// behind it instead of vanishing when the busy op is dropped.
const CACHE_PREFIX = 'loom_cache:'
const OUTBOX_PREFIX = 'loom_outbox:'

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const v = JSON.parse(raw)
      if (Array.isArray(v)) return v
    }
  } catch { /* corrupt or unavailable */ }
  return fallback
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* quota */ }
}

export function loadCache(dbId) { return read(CACHE_PREFIX + dbId, null) }
export function saveCache(dbId, threads) { write(CACHE_PREFIX + dbId, threads) }

// A `busy` flag left by a closed tab means nothing on the next launch.
export function loadOutbox(dbId) {
  return read(OUTBOX_PREFIX + dbId, []).map(o => {
    if (!o || !o.busy) return o
    const { busy: _b, ...rest } = o
    return rest
  })
}
export function saveOutbox(dbId, ops) {
  if (ops.length === 0) {
    try { localStorage.removeItem(OUTBOX_PREFIX + dbId) } catch { /* ignore */ }
    return
  }
  write(OUTBOX_PREFIX + dbId, ops)
}

// Add an op, folding it into what is already queued where that is safe:
// a patch to a thread whose create is still queued merges into the create; two
// patches to one thread merge; a remove of a still-queued create cancels both.
export function enqueueOp(ops, op) {
  if (op.kind === 'patch') {
    const create = ops.find(o => o.kind === 'create' && o.tmp === op.id && !o.busy)
    if (create) return ops.map(o => (o === create ? { ...o, thread: { ...o.thread, ...op.patch } } : o))
    const last = ops[ops.length - 1]
    if (last && last.kind === 'patch' && last.id === op.id && !last.busy) {
      return [...ops.slice(0, -1), { ...last, patch: { ...last.patch, ...op.patch } }]
    }
  }
  if (op.kind === 'remove') {
    if (ops.some(o => o.kind === 'create' && o.tmp === op.id && !o.busy)) {
      return ops.filter(o => !((o.kind === 'create' && o.tmp === op.id) || (o.kind === 'patch' && o.id === op.id)))
    }
  }
  return [...ops, op]
}

// Lay queued ops over a board (a fresh server list or the cache), so what is
// on screen includes changes not yet in Notion. Idempotent: a cached board that
// already shows a queued create is not given a second copy.
export function overlay(threads, ops) {
  let out = [...threads]
  for (const op of ops) {
    if (op.kind === 'create') {
      if (!out.some(t => t.id === op.tmp)) out.push({ skein: null, day: null, order: 0, done: false, ...op.thread, id: op.tmp, pending: true })
    } else if (op.kind === 'patch') {
      out = out.map(t => (t.id === op.id ? { ...t, ...op.patch, pending: true } : t))
    } else if (op.kind === 'remove') {
      out = out.filter(t => t.id !== op.id)
    }
  }
  return out
}

// After a queued create lands, later ops that named its temporary id must name
// the real one.
export function renameInOps(ops, tmp, realId) {
  return ops.map(o => (o.id === tmp ? { ...o, id: realId } : o))
}
