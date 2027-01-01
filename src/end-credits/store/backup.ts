import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { dayStamp, saveFile, type BackupSource, type SaveResult } from '../../shared/backup'
import { EMPTY, type Library, type Title, type Viewing } from '../domain'
import { countUnsent } from './notion'

export const DB = 'end-credits'
export const LIBRARY = 'library'
const LAST = 'backup:last:end-credits'
/** Said on when something outside the app (the Cabinet, another tab) changed the diary. */
export const CHANNEL = 'end-credits'

/** An extra: Notion has all of it. Neither connection is in here. */
export interface BackupFile { app: 'end-credits'; version: 1; exportedAt: string; library: Library }
export const fileOf = (library: Library, now = new Date()): BackupFile | null => (library.titles.length ? { app: 'end-credits', version: 1, exportedAt: now.toISOString(), library } : null)

const str = (x: unknown): x is string => typeof x === 'string' && x !== ''
const isTitle = (t: any): t is Title => t && str(t.id) && str(t.title) && (t.kind === 'film' || t.kind === 'series') && !!t.mine && typeof t.mine === 'object'
const isViewing = (v: any): v is Viewing => v && str(v.id) && str(v.title) && !Number.isNaN(Date.parse(v.at)) && ['trakt', 'hand', 'stremio', 'app'].includes(v.by) && (v.season === undefined) === (v.episode === undefined)
export function parseBackup(raw: unknown): { ok: true; value: BackupFile } | { ok: false; error: string } {
  const f = raw as Partial<BackupFile> | null
  if (!f || f.app !== 'end-credits' || !f.library) return { ok: false, error: 'That file isn’t an End Credits backup.' }
  if (f.version !== 1) return { ok: false, error: 'That backup was made by a newer End Credits. Reload the app, then try again.' }
  const { titles, viewings } = f.library
  if (!Array.isArray(titles) || !Array.isArray(viewings) || !titles.every(isTitle) || !viewings.every(isViewing) || Number.isNaN(Date.parse(f.exportedAt ?? ''))) return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
  return { ok: true, value: f as BackupFile }
}
/** Restored rows are sent to Notion again as they now are; the ones it has keep their row. */
export const restored = ({ library }: BackupFile): Library => ({ titles: library.titles.map((t) => ({ ...t, unsent: { facts: true, mine: true } })), viewings: library.viewings.map((v) => ({ ...v, unsent: true })) })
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
      const r = await saveFile(`end-credits-backup-${dayStamp()}.json`, JSON.stringify(file), 'End Credits backup')
      if (r !== 'cancelled') b.mark(file.exportedAt)
      return r
    },
    read: (text) => {
      let raw: unknown = null
      try { raw = JSON.parse(text) } catch { /* not a backup */ }
      const r = parseBackup(raw)
      return r.ok ? { ok: true, value: r.value, from: r.value.exportedAt, detail: `It has ${r.value.library.titles.length} titles and ${r.value.library.viewings.length} viewings.` } : r
    },
    restore: async (f) => { await b.put(f); await onRestored(); return { ok: true } },
    last: b.last,
  }
}
