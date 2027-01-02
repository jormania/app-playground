import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { plural } from '../../shared/words'
import type { BackupSource } from '../../shared/backup'
import { backupSourceOf, deviceBackupOf } from '../../collection/backup'
import { EMPTY, type Book, type Library, type Note, type PastReading, type Want } from '../domain'
import { isGoal } from '../lib/goal'
import { countUnsent } from './notion'
import { connected, loadSettings, saveSettings, type Settings } from './settings'

export const DB = 'marginalia'
export const LIBRARY = 'library'
/** Said on when something outside the app (the Cabinet, another tab) changed the library. */
export const CHANNEL = 'marginalia'

/** Everything the library knows, without the covers: those come back with a reading, or from Notion. */
export interface BackupFile { app: 'marginalia'; version: 1; exportedAt: string; library: Library; /** What you chose in Settings. Never the token or the page: those are this device's. */ choices?: Choices }
export type Choices = Pick<Settings, 'autoRead' | 'askLibrary' | 'calibre'>
export const fileOf = (library: Library, now = new Date(), choices?: Choices): BackupFile | null => (library.books.length || library.wants.length ? { app: 'marginalia', version: 1, exportedAt: now.toISOString(), library, ...(choices ? { choices } : {}) } : null)
const choicesOf = (x: Partial<Settings>): Partial<Choices> => ({ ...(typeof x.autoRead === 'boolean' ? { autoRead: x.autoRead } : {}), ...(typeof x.askLibrary === 'boolean' ? { askLibrary: x.askLibrary } : {}), ...(typeof x.calibre === 'string' ? { calibre: x.calibre } : {}) })

const str = (x: unknown): x is string => typeof x === 'string'
const words = (x: unknown): x is string[] => Array.isArray(x) && x.every(str)
const isBook = (b: any): b is Book => b && str(b.id) && str(b.kobo) && str(b.title) && str(b.author) && str(b.added) && ['unread', 'reading', 'finished'].includes(b.status) && Number.isFinite(b.percent) && Number.isFinite(b.secsRead) && words(b.tags) && words(b.shelves) && b.mine && typeof b.mine === 'object'
  && (b.chapters === undefined || (Array.isArray(b.chapters) && b.chapters.every((c: any) => c && str(c.title) && Number.isFinite(c.at))))
const isNote = (n: any): n is Note => n && str(n.id) && str(n.book) && str(n.text) && str(n.said) && str(n.on)
const isWant = (w: any): w is Want => w && str(w.id) && str(w.title) && str(w.author) && str(w.on)
const isPast = (r: any): r is PastReading => r && !Number.isNaN(Date.parse(r.at)) && Number.isFinite(r.books) && (r.since === undefined || !Number.isNaN(Date.parse(r.since))) && Array.isArray(r.news) && r.news.every((n: any) => n && str(n.what) && str(n.title) && str(n.said) && [n.secs, n.from, n.to, n.n].every((x) => x === undefined || Number.isFinite(x)))

export function parseBackup(raw: unknown): { ok: true; value: BackupFile } | { ok: false; error: string } {
  const f = raw as Partial<BackupFile> | null
  if (!f || f.app !== 'marginalia' || !f.library) return { ok: false, error: 'That file isn’t a Marginalia backup.' }
  if (f.version !== 1) return { ok: false, error: 'That backup was made by a newer Marginalia. Reload the app, then try again.' }
  const { books, notes } = f.library
  if (!Array.isArray(books) || !Array.isArray(notes) || !books.every(isBook) || !notes.every(isNote) || Number.isNaN(Date.parse(f.exportedAt ?? ''))) return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
  return { ok: true, value: f as BackupFile }
}
const when = (x: any): x is { at: string } => !!x && typeof x === 'object' && str(x.at) && !Number.isNaN(Date.parse(x.at))
/**
 * Restored rows are sent to Notion again as they now are. Each finds the row it has there by its App ID, not by the row's
 * address: a row that is no longer there would say that it was deleted, and take what left the Kobo with it.
 */
export const restored = ({ library }: BackupFile): Library => ({
  ...EMPTY, ...library, reading: when(library.reading) && str(library.reading.device) ? library.reading : null, elsewhere: when(library.elsewhere) ? library.elsewhere : undefined, held: undefined, goal: isGoal(library.goal) ? library.goal : undefined, past: Array.isArray(library.past) ? library.past.filter(isPast) : [],
  books: library.books.map((b) => ({ ...b, notionId: undefined, unsent: { ...b.unsent, facts: true, mine: true } })),
  notes: library.notes.map((n) => ({ ...n, notionId: undefined, unsent: true, edited: true })),
  wants: (Array.isArray(library.wants) ? library.wants.filter(isWant) : []).map((w) => ({ ...w, notionId: undefined, unsent: true })),
})
/** For the Cabinet's backup of every app, which opens this app's data without the app. */
export const deviceBackup = (store: KeyValueStore = indexedDbStore(DB)) => deviceBackupOf<BackupFile, Library>({
  app: DB, store, library: LIBRARY, fileOf: (lib) => fileOf(lib, new Date(), choicesOf(loadSettings()) as Choices), check: parseBackup, restored,
  also: (f) => { if (f.choices) saveSettings({ ...loadSettings(), ...choicesOf(f.choices) }) },
})
/** Is anything here still to be sent to Notion? The Cabinet asks before it offers another page. */
export const unsentHere = async (store: KeyValueStore = indexedDbStore(DB)) => countUnsent((await store.get<Library>(LIBRARY)) ?? EMPTY) > 0

export const backupSource = (store: KeyValueStore, onRestored: () => void | Promise<void>): BackupSource<BackupFile> => backupSourceOf(deviceBackup(store), {
  app: DB, title: 'Marginalia', onRestored,
  detail: ({ library: l }) => `It has ${plural(l.books.length, 'book')} and ${plural(l.notes.length, 'note')}. It also replaces the verdicts and thoughts you’ve added since${connected(loadSettings()) ? ', in Notion too' : ''}.`,
})
