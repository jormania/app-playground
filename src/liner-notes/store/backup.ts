import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { dayStamp, saveFile, type BackupSource, type SaveResult } from '../../shared/backup'
import { HOWS } from '../../collection/checks'
import { EMPTY, type Album, type Library, type PastReading, type Todo } from '../domain'
import { countUnsent } from './notion'

export const DB = 'liner-notes'
export const LIBRARY = 'library'
const LAST = 'backup:last:liner-notes'
/** Said on when something outside the app (the Cabinet, another tab) changed the library. */
export const CHANNEL = 'liner-notes'

/** Everything the library knows, without the pictures: those come back with a reading, or from Notion. */
export interface BackupFile { app: 'liner-notes'; version: 1; exportedAt: string; library: Library }

export const fileOf = (library: Library, now = new Date()): BackupFile | null => (library.albums.length || library.todos.length ? { app: 'liner-notes', version: 1, exportedAt: now.toISOString(), library } : null)

const str = (x: unknown): x is string => typeof x === 'string'
const isAlbum = (a: any): a is Album => a && str(a.id) && str(a.folder) && str(a.title) && Array.isArray(a.tracks) && Array.isArray(a.missing) && Array.isArray(a.tagTrouble) && Array.isArray(a.fine)
  && a.tracks.every((t: any) => t && str(t.title) && Number.isFinite(t.secs) && Number.isFinite(t.kbps))
const words = (x: unknown): x is string[] => Array.isArray(x) && x.every(str)
/** What came later than the first backups, and what an album does without when it is damaged. */
const trimmed = (a: Album): Album => {
  const { published: p, unread, filesFrom, picture, spills, ...rest } = a
  const list = p && str(p.on) && str(p.id) && Array.isArray(p.tracks) && p.tracks.every((t) => t && str(t.title) && Number.isFinite(t.no) && Number.isFinite(t.disc) && (t.secs === null || Number.isFinite(t.secs)))
  return { ...rest, ...(list ? { published: p } : {}), ...(words(unread) ? { unread } : {}), ...(str(filesFrom) ? { filesFrom } : {}), ...(str(picture) ? { picture } : {}), ...(words(spills) ? { spills } : {}) }
}
const isPast = (r: any): r is PastReading => r && !Number.isNaN(Date.parse(r.at)) && Number.isFinite(r.albums) && Number.isFinite(r.bytes) && words(r.added) && words(r.gone) && words(r.done) && Array.isArray(r.changed) && r.changed.every((c: any) => c && str(c.name) && str(c.what))
/** Why the skill left a job. Damaged, the job does without it. */
const isSaid = (s: any) => s && (HOWS as readonly string[]).includes(s.how) && !Number.isNaN(Date.parse(s.at)) && str(s.text)
const isTodo = (t: any): t is Todo => t && str(t.id) && str(t.kind) && str(t.state) && str(t.title)

export function parseBackup(raw: unknown): { ok: true; value: BackupFile } | { ok: false; error: string } {
  const f = raw as Partial<BackupFile> | null
  if (!f || f.app !== 'liner-notes' || !f.library) return { ok: false, error: 'That file isn’t a Liner Notes backup.' }
  if (f.version !== 1) return { ok: false, error: 'That backup was made by a newer Liner Notes. Reload the app, then try again.' }
  const { albums, todos } = f.library
  if (!Array.isArray(albums) || !Array.isArray(todos) || !albums.every(isAlbum) || !todos.every(isTodo) || Number.isNaN(Date.parse(f.exportedAt ?? ''))) return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
  return { ok: true, value: f as BackupFile }
}

/** Restored rows are sent to Notion again as they now are; the ones it has keep their row. */
export const restored = ({ library }: BackupFile): Library => ({
  ...EMPTY, ...library,
  past: Array.isArray(library.past) ? library.past.filter(isPast) : undefined,
  albums: library.albums.map(trimmed).map((a) => ({ ...a, unsent: { ...a.unsent, facts: true, note: true } })),
  todos: library.todos.map((t) => ({ ...t, said: isSaid(t.said) ? t.said : undefined, unsent: true })),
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
      const r = await saveFile(`liner-notes-backup-${dayStamp()}.json`, JSON.stringify(file), 'Liner Notes backup')
      if (r !== 'cancelled') b.mark(file.exportedAt)
      return r
    },
    read: (text) => {
      let raw: unknown = null
      try { raw = JSON.parse(text) } catch { /* not a backup */ }
      const r = parseBackup(raw)
      return r.ok ? { ok: true, value: r.value, from: r.value.exportedAt, detail: `It has ${r.value.library.albums.length} albums and ${r.value.library.todos.length} to-dos.` } : r
    },
    restore: async (f) => { await b.put(f); await onRestored(); return { ok: true } },
    last: b.last,
  }
}
