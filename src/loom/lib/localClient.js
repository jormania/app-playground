// The offline / demo client. Loom is local-first: this holds the whole thread
// array in localStorage and is the single source of truth until a Notion token
// is set (see store.js). Same method surface as notionClient — list/create/
// update/remove — so the app never knows which one it's talking to.
import { demoThreads } from './fixtures.js'

const STORE_KEY = 'loom_threads'
const SEED_KEY = 'loom_seeded'
// The demo store's own trash, mirroring Notion's: an unravelled thread waits
// here for TRASH_DAYS and can be restored until then.
const TRASH_KEY = 'loom_trash'
export const TRASH_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

function readTrash(now = Date.now()) {
  let list = []
  try { list = JSON.parse(localStorage.getItem(TRASH_KEY) || '[]') } catch { /* ignore */ }
  if (!Array.isArray(list)) return []
  return list.filter(t => t && now - Date.parse(t.trashedAt) < TRASH_DAYS * DAY_MS)
}

function writeTrash(list) {
  try { localStorage.setItem(TRASH_KEY, JSON.stringify(list)) } catch { /* quota */ }
}

function read() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return null
}

function write(threads) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(threads)) } catch { /* quota */ }
}

// A stable-ish local id — good enough for a single-device demo store.
function newId() {
  return `loom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function createLocalClient() {
  return {
    mode: 'demo',

    // First run seeds the demo threads once; after that we respect whatever the
    // user has (even an empty board — clearing everything must stick, not reseed).
    async listThreads() {
      const existing = read()
      if (existing) return existing
      let seeded = false
      try { seeded = localStorage.getItem(SEED_KEY) === '1' } catch { /* ignore */ }
      if (seeded) return []
      const seed = demoThreads()
      write(seed)
      try { localStorage.setItem(SEED_KEY, '1') } catch { /* ignore */ }
      return seed
    },

    async createThread(thread) {
      const threads = read() || []
      const created = { ...thread, id: newId() }
      write([...threads, created])
      return created
    },

    async updateThread(id, patch) {
      const threads = read() || []
      const next = threads.map(t => (t.id === id ? { ...t, ...patch, id } : t))
      write(next)
      return next.find(t => t.id === id) || null
    },

    async removeThread(id) {
      const threads = read() || []
      const gone = threads.find(t => t.id === id)
      write(threads.filter(t => t.id !== id))
      if (gone) writeTrash([{ ...gone, trashedAt: new Date().toISOString() }, ...readTrash()])
      return { ok: true }
    },

    // Newest first; anything older than TRASH_DAYS is purged on read.
    async listTrashed() {
      const list = readTrash()
      writeTrash(list)
      return [...list].sort((a, b) => Date.parse(b.trashedAt) - Date.parse(a.trashedAt))
    },

    async restoreThread(id) {
      const trash = readTrash()
      const item = trash.find(t => t.id === id)
      if (!item) throw new Error('That thread is no longer in the trash.')
      const thread = { ...item }
      delete thread.trashedAt
      writeTrash(trash.filter(t => t.id !== id))
      write([...(read() || []), thread])
      return thread
    },

    // Replace the whole board (used by "clear the loom" and by tests).
    async replaceAll(threads) {
      write(threads)
      try { localStorage.setItem(SEED_KEY, '1') } catch { /* ignore */ }
      return threads
    },
  }
}
