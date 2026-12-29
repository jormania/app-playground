import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { dayStamp, saveFile, type BackupSource, type SaveResult } from '../../shared/backup'
import { EMPTY, type Book, type Library, type Note, type PastReading, type Want } from '../domain'
import { countUnsent } from './notion'

export const DB = 'marginalia'
export const LIBRARY = 'library'
const LAST = 'backup:last:marginalia'
/** Said on when something outside the app (the Cabinet, another tab) changed the library. */
export const CHANNEL = 'marginalia'

/** Everything the library knows, without the covers: those come back with a reading, or from Notion. */
export interface BackupFile { app: 'marginalia'; version: 1; exportedAt: string; library: Library }
export const fileOf = (library: Library, now = new Date()): BackupFile | null => (library.books.length || library.wants.length ? { app: 'marginalia', version: 1, exportedAt: now.toISOString(), library } : null)

const str = (x: unknown): x is string => typeof x === 'string'
const words = (x: unknown): x is string[] => Array.isArray(x) && x.every(str)
const isBook = (b: any): b is Book => b && str(b.id) && str(b.kobo) && str(b.title) && str(b.author) && str(b.added) && ['unread', 'reading', 'finished'].includes(b.status) && Number.isFinite(b.percent) && Number.isFinite(b.secsRead) && words(b.tags) && words(b.shelves) && b.mine && typeof b.mine === 'object'
  && (b.chapters === undefined || (Array.isArray(b.chapters) && b.chapters.every((c: any) => c && str(c.title) && Number.isFinite(c.at))))
const isNote = (n: any): n is Note => n && str(n.id) && str(n.book) && str(n.text) && str(n.said) && str(n.on)
const isWant = (w: any): w is Want => w && str(w.id) && str(w.title) && str(w.author) && str(w.on)
const isPast = (r: any): r is PastReading => r && !Number.isNaN(Date.parse(r.at)) && Number.isFinite(r.books) && Array.isArray(r.news) && r.news.every((n: any) => n && str(n.what) && str(n.title) && str(n.said))

export function parseBackup(raw: unknown): { ok: true; value: BackupFile } | { ok: false; error: string } {
  const f = raw as Partial<BackupFile> | null
  if (!f || f.app !== 'marginalia' || !f.library) return { ok: false, error: 'That file isn’t a Marginalia backup.' }
  if (f.version !== 1) return { ok: false, error: 'That backup was made by a newer Marginalia. Reload the app, then try again.' }
  const { books, notes } = f.library
  if (!Array.isArray(books) || !Array.isArray(notes) || !books.every(isBook) || !notes.every(isNote) || Number.isNaN(Date.parse(f.exportedAt ?? ''))) return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
  return { ok: true, value: f as BackupFile }
}
/** Restored rows are sent to Notion again as they now are; the ones it has keep their row. */
export const restored = ({ library }: BackupFile): Library => ({
  ...EMPTY, ...library, past: Array.isArray(library.past) ? library.past.filter(isPast) : [],
  books: library.books.map((b) => ({ ...b, unsent: { ...b.unsent, facts: true, mine: true } })),
  notes: library.notes.map((n) => ({ ...n, unsent: true })),
  wants: (Array.isArray(library.wants) ? library.wants.filter(isWant) : []).map((w) => ({ ...w, unsent: true })),
})
export const announce = () => { if (typeof BroadcastChannel === 'undefined') return; const c = new BroadcastChannel(CHANNEL); c.postMessage('changed'); c.close() }

/** For the Cabinet's backup of every app, which opens this app's data without the app. */
export const deviceBackup = (store: KeyValueStore = indexedDbStore(DB)) => ({
  build: async () => { const lib = await store.get<Library>(LIBRARY); return lib ? fileOf(lib) : null },
  check: parseBackup,
  put: async (f: BackupFile) => { await store.set(LIBRARY, restored(f)); announce() },
  last: () => readJson<string | null>(LAST, null),
  mark: (at: string) => { writeJson(LAST, at) },
})
/** Is anything here still to be sent to Notion? The Cabinet asks before it offers another page. */
export const unsentHere = async (store: KeyValueStore = indexedDbStore(DB)) => countUnsent((await store.get<Library>(LIBRARY)) ?? EMPTY) > 0

export function backupSource(store: KeyValueStore, onRestored: () => void | Promise<void>): BackupSource<BackupFile> {
  const b = deviceBackup(store)
  return {
    save: async (): Promise<SaveResult> => {
      const file = await b.build()
      if (!file) return 'empty'
      const r = await saveFile(`marginalia-backup-${dayStamp()}.json`, JSON.stringify(file), 'Marginalia backup')
      if (r !== 'cancelled') b.mark(file.exportedAt)
      return r
    },
    read: (text) => {
      let raw: unknown = null
      try { raw = JSON.parse(text) } catch { /* not a backup */ }
      const r = parseBackup(raw)
      return r.ok ? { ok: true, value: r.value, from: r.value.exportedAt, detail: `It has ${r.value.library.books.length} books and ${r.value.library.notes.length} notes.` } : r
    },
    restore: async (f) => { await b.put(f); await onRestored(); return { ok: true } },
    last: b.last,
  }
}
