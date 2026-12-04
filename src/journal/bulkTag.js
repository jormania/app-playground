// Turning a recurring word into a tag: the one place the app writes to many delights at
// once, so every step is shown before it happens and can be taken back after.
//
//   plan  — which delights hold the word, and what each one's tags become. Pure.
//   apply — writes them one at a time, paced for the relay (a conflict-checked update is
//           two requests; the relay allows 20 in 10 s), each against the copy it was
//           planned from, so a delight changed elsewhere meanwhile is skipped and named,
//           never overwritten. Offline, each write joins the outbox like any edit.
//   undo  — the same, taking the tag off exactly the delights this run added it to.
//
// Only the Tags of a delight change. Its text is never touched.
import { foldText } from '../shared/text'
import { terms } from './connections.js'

/** Delights whose title or text holds the word (as motifs() counts it), newest first. */
export function motifMatches(entries, word) {
  const key = foldText(word)
  return (entries || [])
    .filter(e => e && e.date && terms(`${e.title || ''} ${e.entry || ''}`).includes(key))
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** A tag name as Notion will take it: no commas, trimmed, at most 100 characters. */
export function cleanTagName(name) {
  return String(name || '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
}

/** The spelling to use: an existing tag that folds the same wins, so no near-duplicate option. */
export function resolveTagName(name, entries) {
  const clean = cleanTagName(name)
  const key = foldText(clean)
  for (const e of entries || []) for (const t of e.tags || []) if (foldText(t) === key) return t
  return clean
}

const hasTag = (e, tag) => (e.tags || []).some(t => foldText(t) === foldText(tag))

/** What adding `tag` to these delights would do: [{ entry, next }], skipping ones that have it. */
export function planTagging(entries, tag, ids) {
  const wanted = new Set(ids)
  return (entries || [])
    .filter(e => wanted.has(e.id) && !hasTag(e, tag))
    .map(e => ({ entry: e, next: { ...e, tags: [...(e.tags || []), tag] } }))
}

/** Taking `tag` off these delights again (only those that still carry it). */
export function planUntagging(entries, tag, ids) {
  const wanted = new Set(ids)
  return (entries || [])
    .filter(e => wanted.has(e.id) && hasTag(e, tag))
    .map(e => ({ entry: e, next: { ...e, tags: (e.tags || []).filter(t => foldText(t) !== foldText(tag)) } }))
}

const wait = (ms) => new Promise(r => setTimeout(r, ms))
// The entry as an edit would send it: the app's own markers stay out of the outbox.
const writable = (e) => { const out = { ...e }; delete out.pending; delete out.blocked; return out }

/**
 * Write a plan. Returns { done: [ids], skipped: [{ entry, reason }] }. A conflict or a
 * refusal skips that delight and goes on; `signal.aborted` stops before the next write.
 */
export async function applyPlan(client, plan, { spacingMs = 1100, onProgress, sleep = wait, signal } = {}) {
  const done = []
  const skipped = []
  for (let i = 0; i < plan.length; i++) {
    if (signal?.aborted) break
    if (i) await sleep(spacingMs)
    const { entry, next } = plan[i]
    try {
      await client.updateEntry(entry.id, writable(next), { base: entry })
      done.push(entry.id)
    } catch (err) {
      skipped.push({ entry, reason: err?.code === 'conflict' ? 'changed elsewhere since it was read' : (err?.message || 'Notion refused it') })
    }
    onProgress?.({ done: i + 1, total: plan.length })
  }
  return { done, skipped }
}

// The last run, kept on this device so it can be undone after the dialog is closed.
const LAST_KEY = 'jod_last_tagging'
export function getLastTagging() {
  try { const v = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); return v && v.tag && Array.isArray(v.ids) ? v : null } catch { return null }
}
export function setLastTagging(run) {
  try {
    if (run) localStorage.setItem(LAST_KEY, JSON.stringify(run))
    else localStorage.removeItem(LAST_KEY)
  } catch { /* ignore */ }
}
