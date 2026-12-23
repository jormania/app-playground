import { indexedDbStore as sharedIndexedDbStore } from '../../shared/kvStore'
import type { KeyValueStore } from '../../shared/kvStore'
import { normalisePreferences } from '../domain/types'
import type {
  ListenerPreferences,
  Album, Artist, Comparison, Concert, Explanation, Feedback, ListeningEvent, NotionSyncState, Programme,
  ProgrammeOption, Recording, Resource, TasteProfile, Theme, ThemeExploration, WeekRecord, Work,
} from '../domain/types'

/**
 * The Long Listen's primary database: IndexedDB on this device, in a database of
 * its own (`long-listen`), one record per entity under a typed key. Notion is a
 * human-readable mirror of part of this (notion/mirror.ts), never the source.
 *
 * The store seam itself now lives in src/shared/kvStore.ts (promoted when
 * Mat Days needed the same thing); these are thin re-exports so every existing
 * import, and every test that runs on memory, keeps working unchanged.
 */
export type { KeyValueStore } from '../../shared/kvStore'
export { memoryStore } from '../../shared/kvStore'

/** The journal's database keeps the name it always had; the side room's is its own (app/room.ts). */
export function indexedDbStore(database = 'long-listen'): KeyValueStore {
  return sharedIndexedDbStore(database, 'records')
}

export const PREFIX = 'll:v1:'

/**
 * A record asked for by an address that holds nothing — an old link, a typo,
 * a programme from a journey started afresh. Told apart from a failure because
 * trying again can never help: the screen says so and offers a way back.
 */
export class NotFound extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFound'
  }
}

export class Collection<T> {
  constructor(
    private readonly store: KeyValueStore,
    readonly name: string,
    private readonly keyOf: (value: T) => string,
  ) {}

  private key(id: string) {
    return `${PREFIX}${this.name}:${id}`
  }

  get(id: string): Promise<T | undefined> {
    return this.store.get<T>(this.key(id))
  }

  async require(id: string): Promise<T> {
    const v = await this.get(id)
    if (v === undefined) throw new NotFound(`${this.name} ${id} is missing`)
    return v
  }

  put(value: T): Promise<void> {
    return this.store.set(this.key(this.keyOf(value)), value)
  }

  putMany(values: T[]): Promise<void> {
    return this.store.setMany(values.map((v) => [this.key(this.keyOf(v)), v]))
  }

  delete(id: string): Promise<void> {
    return this.store.del(this.key(id))
  }

  async all(): Promise<T[]> {
    const prefix = `${PREFIX}${this.name}:`
    const rows = await this.store.entries()
    return rows.filter(([k]) => k.startsWith(prefix)).map(([, v]) => v as T)
  }

  async many(ids: string[]): Promise<T[]> {
    const got: (T | undefined)[] = await Promise.all(ids.map((id) => this.get(id)))
    return got.filter((v): v is T => v !== undefined)
  }
}

const SINGLETON = {
  taste: `${PREFIX}singleton:taste`,
  preferences: `${PREFIX}singleton:preferences`,
  meta: `${PREFIX}singleton:meta`,
}

export interface Mark {
  id: string
  at: string
  value?: unknown
}

export interface Meta {
  /** Schema version of what's stored, for future migrations. */
  schema: 1
  createdAt: string
}

export const EMPTY_TASTE: TasteProfile = { observations: [], questions: [], notesToCurator: '', updatedAt: '' }

/** The mark a restore leaves on a device new to its notebook: `value.since`, when the backup was made (notion/mirror.ts, NotebookHeld). */
export const NOTION_LOOK = 'notion:look'
/** Which copy in Notion this device carries on from (notion/copy.ts). The device's own: a backup never brings one, and a restore or a fresh start here keeps it. */
const NOTION_COPY = 'notion:copy'

/**
 * Everything the app keeps, by collection. Every screen and service goes
 * through one of these rather than the raw store.
 */
export class Repo {
  readonly themes: Collection<Theme>
  readonly explorations: Collection<ThemeExploration>
  readonly weeks: Collection<WeekRecord>
  readonly options: Collection<ProgrammeOption>
  readonly programmes: Collection<Programme>
  readonly comparisons: Collection<Comparison>
  readonly works: Collection<Work>
  readonly recordings: Collection<Recording>
  readonly albums: Collection<Album>
  readonly artists: Collection<Artist>
  readonly events: Collection<ListeningEvent>
  readonly feedback: Collection<Feedback>
  readonly resources: Collection<Resource>
  readonly explanations: Collection<Explanation>
  readonly notion: Collection<NotionSyncState>
  /** Small facts with no entity of their own: "resources searched for prog_x". */
  readonly marks: Collection<Mark>
  readonly concerts: Collection<Concert>

  /**
   * Which journey this is: bumped by a fresh start. A curator call takes a
   * minute; anything that read the journey before a fresh start and answers
   * after it must not write the old journey back into the cleared store, so
   * Journey compares this before and after each call. Per page, in memory —
   * a fresh start is made from this page.
   */
  private epoch = 0
  get generation(): number {
    return this.epoch
  }

  constructor(readonly store: KeyValueStore) {
    const c = <T,>(name: string, keyOf: (v: T) => string) => new Collection<T>(store, name, keyOf)
    this.themes = c('theme', (v) => v.id)
    this.explorations = c('exploration', (v) => v.id)
    this.weeks = c('week', (v) => v.weekKey)
    this.options = c('option', (v) => v.id)
    this.programmes = c('programme', (v) => v.id)
    this.comparisons = c('comparison', (v) => v.id)
    this.works = c('work', (v) => v.id)
    this.recordings = c('recording', (v) => v.id)
    this.albums = c('album', (v) => v.id)
    this.artists = c('artist', (v) => v.id)
    this.events = c('event', (v) => v.id)
    this.feedback = c('feedback', (v) => v.id)
    this.resources = c('resource', (v) => v.id)
    this.explanations = c('explanation', (v) => v.id)
    this.notion = c('notion', (v) => v.key)
    this.marks = c('mark', (v) => v.id)
    this.concerts = c('concert', (v) => v.id)
  }

  async taste(): Promise<TasteProfile> {
    // Filled out, so a profile from a backup missing a part (no questions yet) reads as empty there, not as a crash.
    const t = await this.store.get<Partial<TasteProfile>>(SINGLETON.taste)
    return { ...structuredClone(EMPTY_TASTE), ...t, observations: t?.observations ?? [], questions: t?.questions ?? [], notesToCurator: t?.notesToCurator ?? '' }
  }

  saveTaste(profile: TasteProfile): Promise<void> {
    return this.store.set(SINGLETON.taste, profile)
  }

  async preferences(): Promise<ListenerPreferences> {
    return normalisePreferences(await this.store.get<Partial<ListenerPreferences>>(SINGLETON.preferences))
  }

  savePreferences(p: ListenerPreferences): Promise<void> {
    return this.store.set(SINGLETON.preferences, p)
  }

  /** Programmes are snapshots: once written, never overwritten. */
  async addProgramme(p: Programme): Promise<void> {
    if (await this.programmes.get(p.id)) throw new Error(`Programme ${p.id} already exists — programmes are immutable`)
    await this.programmes.put(p)
  }

  async ensureMeta(now: string): Promise<Meta> {
    const m = await this.store.get<Meta>(SINGLETON.meta)
    if (m) return m
    const fresh: Meta = { schema: 1, createdAt: now }
    await this.store.set(SINGLETON.meta, fresh)
    return fresh
  }

  /** Every record, for a one-file backup. */
  async exportAll(room: 'journal' | 'side' = 'journal'): Promise<{ app: 'the-long-listen'; version: 1; room?: 'side'; exportedAt: string; records: Record<string, unknown> }> {
    const rows = await this.store.entries()
    return {
      app: 'the-long-listen',
      version: 1,
      // The side room's backup says so (app/room.ts): it restores into the side room only. The journal's are as they always were.
      ...(room === 'side' ? { room } : {}),
      exportedAt: new Date().toISOString(),
      records: Object.fromEntries(rows.filter(([k]) => k.startsWith(PREFIX))),
    }
  }

  /**
   * A fresh start: forget the whole journey — weeks, programmes, threads,
   * listening, feedback, what the curator learned about the listener — and
   * keep only what the listener set up: their music & exploration
   * preferences, and the Notion notebook's location (so its databases are
   * reused, not duplicated). Credentials and appearance live in this
   * device's settings, outside the store, and are untouched.
   */
  async freshStart(): Promise<void> {
    // First, so a curator call already in flight sees it the moment it answers.
    this.epoch++
    const prefs = await this.preferences()
    // What is kept is never deleted, only rewritten, and all of it in one change: a page
    // closed halfway leaves the journey whole or gone, never half of it.
    const keep = new Set([SINGLETON.preferences, `${PREFIX}mark:notion:setup`, `${PREFIX}mark:${NOTION_LOOK}`, `${PREFIX}mark:${NOTION_COPY}`])
    const clear = (await this.store.keys()).filter((k) => k.startsWith(PREFIX) && !keep.has(k))
    await this.store.replace(clear, [[SINGLETON.preferences, { ...prefs, nextRequest: '' }]])
  }

  /**
   * The notebook pages a restore of `backup` would leave behind: rows written
   * for this device's journey that the backup doesn't know. Their states go
   * with the journey they mirror, so unless they are taken to Notion's trash
   * first, nothing would ever update or remove them. (The taste page is not
   * one: it is rewritten from the restored taste.)
   */
  async notionLeaving(backup: unknown): Promise<NotionSyncState[]> {
    const records = (backup as { records?: Record<string, unknown> })?.records ?? {}
    return (await this.notion.all()).filter((st) => st.key !== 'taste' && !(`${PREFIX}notion:${st.key}` in records))
  }

  /**
   * Restore a backup: it replaces the journey on this device — two journeys
   * merged into one would be neither (weeks from one, threads from the other,
   * the taste of the last). The settings screen saves the journey it replaces
   * to the downloads first. Notion: every page is checked again on the next
   * sync — a page the backup knows may since have gone to the trash (a fresh
   * start does that) and is then written afresh — and the taste page is
   * rewritten. Where the backup has no notebook, this device's is kept.
   * On a device that didn't write that notebook itself, `NOTION_LOOK` has the
   * mirror look first: the notebook may have moved on since the backup.
   */
  async importAll(backup: unknown, room: 'journal' | 'side' = 'journal'): Promise<number> {
    const refused = checkBackup(backup, room)
    if (refused) throw new Error(refused)
    const pairs = backupPairs((backup as { records: Record<string, unknown> }).records)
      .filter(([k]) => k !== `${PREFIX}notion:taste` && k !== `${PREFIX}mark:${NOTION_LOOK}` && k !== `${PREFIX}mark:${NOTION_COPY}`)
      .map(([k, v]): [string, unknown] => (k.startsWith(`${PREFIX}notion:`) ? [k, { ...(v as NotionSyncState), hash: '' }] : [k, v]))
    // Like a fresh start, a restore replaces the journey a curator call in
    // flight was asked about: its answer must not be written over the backup.
    this.epoch++
    const incoming = new Set(pairs.map(([k]) => k))
    // This device's notebook stays unless the backup brings one; everything else not in the backup goes.
    const setup = `${PREFIX}mark:notion:setup`
    const gone = (await this.store.keys()).filter((k) => k.startsWith(PREFIX) && !incoming.has(k) && k !== setup && k !== `${PREFIX}mark:${NOTION_COPY}`)
    const page = (mark: unknown) => (mark as { value?: { pageId?: string } } | undefined)?.value?.pageId
    const here = page(await this.marks.get('notion:setup'))
    const theirs = page(pairs.find(([k]) => k === setup)?.[1])
    if (theirs && (here !== theirs || (await this.marks.get(NOTION_LOOK)))) {
      const at = (backup as { exportedAt?: unknown }).exportedAt
      const since = typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : undefined
      pairs.push([`${PREFIX}mark:${NOTION_LOOK}`, { id: NOTION_LOOK, at: new Date().toISOString(), value: { since } }])
    }
    // One change: a restore that fails halfway leaves the journey that was here, not a mixture.
    await this.store.replace(gone, pairs)
    return pairs.length
  }
}

/** A backup's records the store would take: ours, and each one a record. */
function backupPairs(records: Record<string, unknown>): [string, unknown][] {
  return Object.entries(records).filter(([k, v]) => k.startsWith(PREFIX) && v && typeof v === 'object')
}

/**
 * Why a file can't be restored, in the listener's words — or null when it
 * can. Asked before the confirmation, so a file that would be refused never
 * gets as far as "Replace this journey?", and asked again by `importAll`.
 */
export function checkBackup(backup: unknown, room: 'journal' | 'side' = 'journal'): string | null {
  const b = backup as { app?: unknown; version?: unknown; room?: unknown; records?: unknown } | null
  if (!b || typeof b !== 'object' || b.app !== 'the-long-listen') return 'That file isn’t a backup from this app. Nothing here was changed.'
  if (b.version !== 1) return 'That backup was made by a newer version of the app. Nothing here was changed.'
  // Each room restores only its own journey: the side room's weeks in the journal would be neither room's.
  const from = b.room === 'side' ? 'side' : 'journal'
  if (from !== room) return from === 'side' ? 'That backup is the side room’s. Go to the side room to restore it. Nothing here was changed.' : 'That backup is the main hall’s. Go to the main hall to restore it. Nothing here was changed.'
  if (!b.records || typeof b.records !== 'object' || Array.isArray(b.records)) return 'That backup can’t be read. Nothing here was changed.'
  if (!backupPairs(b.records as Record<string, unknown>).length) return 'That backup holds nothing to restore. Nothing here was changed.'
  return null
}
