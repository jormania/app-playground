// Export and the demo → Notion move (LOOM_AUDIT.md P1-10). Your threads are
// yours: a JSON file holds everything (threads plus rhythms, drafts and skein
// order); a CSV holds the threads in the Starter Template's own columns, so it
// imports straight into a Notion database.
import { snapshot } from './configSync.js'

const DEMO_KEY = 'loom_threads'

export function toJson(threads, now = new Date()) {
  const clean = threads.map(({ id, title, skein, day, order, done }) => ({ id, title, skein: skein || null, day: day || null, order: order ?? 0, done: !!done }))
  return JSON.stringify({ app: 'loom', v: 1, exportedAt: now.toISOString(), threads: clean, settings: snapshot() }, null, 2)
}

function cell(v) {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(threads) {
  const rows = [['Name', 'Skein', 'Day', 'Order', 'Done']]
  for (const t of threads) rows.push([t.title, t.skein || '', t.day || '', t.order ?? 0, t.done ? 'Yes' : 'No'])
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function download(filename, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// The demo store's threads (kept on the device even after a token is saved).
export function readDemoThreads() {
  try {
    const list = JSON.parse(localStorage.getItem(DEMO_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

// Which demo threads the live board doesn't already hold (same title, skein and
// day): the dry-run count, and what a move would create. Never duplicates.
export function demoThreadsToMove(demo, live) {
  const key = t => `${t.title}\u0000${t.skein || ''}\u0000${t.day || ''}`
  const have = new Set(live.map(key))
  const out = []
  for (const t of demo) {
    const k = key(t)
    if (have.has(k)) continue
    have.add(k)
    out.push({ title: t.title, skein: t.skein || null, day: t.day || null, order: t.order ?? 0, done: !!t.done })
  }
  return out
}
