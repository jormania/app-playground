import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { plural } from '../../shared/words'
import type { BackupSource } from '../../shared/backup'
import { backupSourceOf, deviceBackupOf } from '../../collection/backup'
import { EMPTY, type Library, type Title, type Viewing } from '../domain'
import { countUnsent } from './notion'

export const DB = 'end-credits'
export const LIBRARY = 'library'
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
/** For the Cabinet's backup of every app, which opens this app's data without the app. */
export const deviceBackup = (store: KeyValueStore = indexedDbStore(DB)) => deviceBackupOf<BackupFile, Library>({ app: DB, store, library: LIBRARY, fileOf: (lib) => fileOf(lib), check: parseBackup, restored })
/** Is anything here still to be sent to Notion? The Cabinet asks before it offers another page. */
export const unsentHere = async (store: KeyValueStore = indexedDbStore(DB)) => countUnsent((await store.get<Library>(LIBRARY)) ?? EMPTY) > 0

export const backupSource = (store: KeyValueStore, onRestored: () => void | Promise<void>): BackupSource<BackupFile> => backupSourceOf(deviceBackup(store), {
  app: DB, title: 'End Credits', onRestored,
  detail: ({ library: l }) => `It has ${plural(l.titles.length, 'title')} and ${plural(l.viewings.length, 'viewing')}.`,
})
