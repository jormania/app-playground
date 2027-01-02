import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, type ToastInput } from '../../ds'
import { useBusy } from '../../shared/busy'
import { allowed, type There } from '../../shared/drive'
import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { oneTab as oneTabOf, tookOver } from '../../shared/oneTab'
import { resizePhoto } from '../../shared/photo'
import { readJson, writeJson } from '../../shared/storage'
import { useConfirm, type OpenQuestion, type Question } from '../../shared/useConfirm'
import { useDrive } from '../../shared/useDrive'
import { useComeBack } from '../../shared/useComeBack'
import { useOnline } from '../../shared/useOnline'
import { useReadsItself } from '../../shared/useReadsItself'
import { list, plural } from '../../shared/words'
import { buildDemo, demoCalibre, demoFound, demoOpened } from '../data/demo'
import { EMPTY, TROUBLES, type Book, type Goal, type Library, type Mine, type Note, type PastReading, type Trouble, type Want } from '../domain'
import { fromFiles, fromHandle, isThere, koboCover, NotAKobo, pickKobo, readDevice, type Device, type FromKobo } from '../lib/device'
import { readFile } from '../lib/epub'
import { newWant } from '../lib/wants'
import { openingOf } from '../lib/openings'
import { apart, inCalibre, matcher, type Apart } from '../lib/calibre'
import type { FromSkill, Work } from '../../collection/checks'
import { fineOf } from '../lib/checks'
import { askedAt, doneWords, makeFix, newsWords as answerWords, settle, takeAnswers } from '../lib/fixes'
import { fileOf } from '../lib/kobo'
import { later, readGoal, withGoal } from '../lib/goal'
import { applyCalibre, applyFile, clean, dayOf, looksWrong, mergeReading, type Starts } from '../lib/merge'
import type { Asking } from '../lib/openLibrary'
import type { Theirs } from '../lib/authors'
import { useOpenLibrary, type AskedOf, type Looking } from './openLibrary'
import { CHANNEL, DB, LIBRARY } from '../store/backup'
import { absorb, adopted, behind, countUnsent, discard, elsewhere, linkTo, markBook, markNote, markWant, pull, push, readSaid, sayRead, setUp, tell, type Ids, type Link, type Refused } from '../store/notion'
import { connected, loadSettings, saveSettings, SHOWING_KEY, type Settings } from '../store/settings'
import { useCalibre, type Calibre } from './calibre'
import { DRIVE } from './drives'
import { lightUp } from './lights'

export type Showing = 'demo' | 'mine'
const DEMO = 'demo-library'
/** The Notion page this library was last sent to. */
const SENT_TO = 'sent-to'
/** The databases on that page it was sent to: ones made anew in their place are empty. */
const SENT_TABLES = 'sent-tables'
const WHICH = ['books', 'notes', 'wants'] as const
/** Where each file of each book begins: only this device needs it, to place a note. */
const STARTS = 'starts'
/** Books whose files are opened before what they said is kept. */
const AT_ONCE = 8
const cover = (id: string) => `cover:${id}`
const keyOf = (s: Showing) => (s === 'demo' ? DEMO : LIBRARY)

export type SyncState = { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number }
/** `books`: the books' own files are being opened, one after another. */
export interface Progress { what: 'kobo' | 'books'; done: number; total: number; name: string }

interface Marginalia {
  lib: Library
  ready: boolean
  today: string
  showing: Showing
  show: (s: Showing) => void
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** Read the Kobo. `files` come from a plain picker, where the browser can't remember a drive. */
  readIt: (files?: FileList) => Promise<void>
  /** Another drive than last time. */
  pickIt: () => Promise<void>
  /** Is the Kobo connected? Null when there is no telling. */
  there: There | null
  askThere: () => Promise<There | null>
  reading: Progress | null
  stopReading: () => void
  /** Ask Open Library about these again, or about all it hasn't been asked about. */
  lookUp: (books: Book[]) => Promise<void>
  lookUpRest: () => Promise<void>
  looking: Looking | null
  /** The last run isn't finished, and goes on by itself. */
  left: '' | 'down' | 'cut'
  stopLooking: () => void
  /** What else authors wrote, as far as it was asked. */
  ideas: Record<string, AskedOf>
  /** What they brought out lately. */
  fresh: Record<string, AskedOf>
  /** Goes up when what was kept of it has been fetched. */
  freshHad: number
  author: Looking | null
  lookAuthors: (some: Theirs[], quiet?: boolean, what?: 'all' | 'new') => Promise<boolean>
  /** What else some wrote, and then what all of them brought out lately. */
  lookAuthorsUp: (all: Theirs[], lately: Theirs[]) => Promise<void>
  stopAuthors: () => void
  /** What Open Library files beside a book you liked, by that book's id. */
  alike: Record<string, AskedOf>
  liking: { id: string; busy?: boolean } | null
  lookAlike: (book: Book) => Promise<void>
  stopAlike: () => void
  /** So much a year or a week; 0 takes it back. */
  setGoal: (g: Pick<Goal, 'of' | 'n'>) => void
  /** What you say of a book. */
  say: (id: string, patch: Partial<Mine>) => void
  /** The same with a word about it, and Undo. */
  sayAll: (patches: Map<string, Partial<Mine>>, said: string) => void
  changeNote: (id: string, patch: Partial<Pick<Note, 'star' | 'later'>>) => void
  /** Forget a book that has left the Kobo, with its notes, or notes that have. Here and in Notion. */
  forget: (b: Book) => void
  forgetNotes: (ns: Note[]) => void
  /** Put a book on the list to find, change what is said of it, or take it off. */
  want: (w: Pick<Want, 'title' | 'author'> & Partial<Want>) => void
  /** Several at once, with Undo. */
  wantAll: (ws: (Pick<Want, 'title' | 'author'> & Partial<Want>)[], said: string) => void
  changeWant: (id: string, patch: Partial<Pick<Want, 'title' | 'author' | 'why' | 'link' | 'found'>>) => void
  unwant: (w: Want) => void
  /** Calibre's library, where the app may read it, and what is only there or only on the Kobo. */
  calibre: Calibre
  apart: Apart | null
  /** The address that opens Calibre at a book, or null. */
  calibreLink: (b: Pick<Book, 'title' | 'author' | 'uuid' | 'isbn'>) => string | null
  /** Only in Calibre: not to be suggested. */
  onlyThere: (b: { title: string; author: string }) => boolean
  /** Calibre's own number of a book, where its library is known. */
  record: (b: Book) => number | undefined
  /** What was found wrong with a book is as it should be, or isn't after all. */
  fine: (b: Book, ts: Trouble[], on: boolean) => void
  /** Put on the list for the skill, or change what is there. Together, so that one Undo takes it all back. `said` is told then. */
  putOn: (jobs: { id: string; what: Trouble[]; note?: string }[], said: string) => void
  /** Ask the skill again for one it gave back. */
  askAgain: (b: Book) => void
  takeOff: (bs: Book[], said: string) => void
  /** The skill is at it, by its own word. */
  work: Work | null
  coverOf: (b: Book) => Promise<string | null>
  coverNow: (id: string) => string | null
  sync: SyncState
  syncNow: () => Promise<void>
  unsent: number
  online: boolean
  toast: (t: ToastInput | string) => void
  toasts: ReturnType<typeof useToastStack>
  ask: (q: Question) => Promise<boolean>
  question: OpenQuestion | null
  store: KeyValueStore
  asking?: Asking
  reload: () => Promise<void>
  erase: () => Promise<void>
}
const Ctx = createContext<Marginalia | null>(null)
export function useLibrary(): Marginalia { const v = useContext(Ctx); if (!v) throw new Error('useLibrary outside its provider'); return v }

export interface ProviderProps { children: ReactNode; store?: KeyValueStore; now?: () => Date; link?: Link; /** How Open Library is asked, for tests. */ asking?: Asking }
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')
/** How long the example stays as you left it. */
const DEMO_DAYS = 30
const SYNC_AFTER = 1500
const oneTab = (fn: (signal: AbortSignal) => Promise<void>) => oneTabOf('marginalia:sync', fn)
class Unplugged extends Error {}

/** A reading in a sentence. */
export function newsLine(r: PastReading): string {
  const n = (...w: string[]) => r.news.filter((x) => w.includes(x.what)).length
  const marks = r.news.filter((x) => x.what === 'noted').reduce((a, x) => a + (parseInt(x.said, 10) || 0), 0)
  const [done, on] = [n('finished'), n('moved', 'started', 'again')]
  const you = [done && `finished ${plural(done, 'book')}`, on && `read on in ${done ? on : plural(on, 'book')}`].filter((x) => !!x) as string[]
  const came = [marks && plural(marks, 'new note'), n('added') && plural(n('added'), 'new book'), n('back') && `${plural(n('back'), 'book')} back on the Kobo`, n('removed') && `${plural(n('removed'), 'book')} no longer on the Kobo`].filter((x) => !!x) as string[]
  return [you.length && `You ${list(you)}.`, came.length && `${list(came)}.`].filter(Boolean).join(' ') || 'Nothing new since last time.'
}

export function LibraryProvider({ children, store: given, now = () => new Date(), link: givenLink, asking }: ProviderProps) {
  const store = useMemo(() => given ?? indexedDbStore(DB), [given])
  const [settings, setSettings] = useState(loadSettings)
  const [showing, setShowing] = useState<Showing>('demo')
  const showingRef = useRef(showing)
  const [lib, setLib] = useState<Library>(EMPTY)
  const libRef = useRef(lib)
  const [ready, setReady] = useState(false)
  const [reading, setReading] = useState<Progress | null>(null)
  const [sync, setSync] = useState<SyncState>({ state: 'off', refused: [] })
  const [ask, question] = useConfirm()
  const online = useOnline()
  const toasts = useToastStack()
  const { push: pushToast } = toasts
  const toast = useCallback((t: ToastInput | string) => { pushToast(typeof t === 'string' ? { message: t } : t) }, [pushToast])
  const today = dayOf(now())
  const nowRef = useRef(now)
  nowRef.current = now
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const abort = useRef<AbortController | null>(null)
  const haltRef = useRef<(erased?: boolean) => void>(() => {})
  const { there, ask: askThere } = useDrive(store, DRIVE, isThere, ready && showing === 'mine', !!reading)
  const urls = useRef(new Map<string, string>())

  /* ── the library ─────────────────────────────────────────────────────── */
  const channel = useRef<BroadcastChannel | null>(null)
  const made = useRef(0)
  /** What is kept, with what another tab has put there: its word of it may still be on the way. */
  const catchUp = useCallback(async () => {
    for (let n = -1; n !== made.current;) {
      n = made.current
      const l = await store.update<Library>(LIBRARY, (x) => ({ ...EMPTY, ...x }))
      if (showingRef.current !== 'mine') return
      if (n === made.current && JSON.stringify(l) !== JSON.stringify(libRef.current)) { libRef.current = l; setLib(l) }
    }
  }, [store])
  /** False when it couldn't be kept, which has been said then. */
  const change = useCallback(async (fn: (l: Library) => Library, where = showingRef.current): Promise<boolean> => {
    if (where === showingRef.current) { made.current += 1; libRef.current = fn(libRef.current); setLib(libRef.current) }
    try {
      await store.update<Library>(keyOf(where), (l) => fn({ ...EMPTY, ...l }))
      channel.current?.postMessage('changed')
      return true
    } catch (e) { toast({ message: `That couldn’t be saved on this device: ${message(e)}`, tone: 'danger' }); return false }
  }, [store, toast])
  const load = useCallback(async (s: Showing) => {
    let l = await store.get<Library>(keyOf(s))
    // The example is about somebody reading now, so one from weeks ago is made anew.
    if (s === 'demo' && l && nowRef.current().getTime() - Date.parse(l.reading?.at ?? '') > DEMO_DAYS * 86_400_000) l = undefined
    if (!l && s === 'demo') { l = buildDemo(nowRef.current()); await store.set(DEMO, l) }
    showingRef.current = s
    libRef.current = { ...EMPTY, ...l }
    setLib(libRef.current)
    setShowing(s)
    setReady(true)
  }, [store])
  useEffect(() => {
    let here = true
    void (async () => {
      const chosen = readJson<unknown>(SHOWING_KEY, null)
      const own = await store.get<Library>(LIBRARY).catch(() => undefined)
      // A first visit opens on the example, so the app is never an empty page.
      const s: Showing = chosen === 'demo' || chosen === 'mine' ? chosen : own?.books.length || connected(loadSettings()) ? 'mine' : 'demo'
      if (here) await load(s)
    })().catch((e) => { toast({ message: message(e), tone: 'danger' }); setReady(true) })
    return () => { here = false }
  }, [load, store, toast])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const c = new BroadcastChannel(CHANNEL)
    channel.current = c
    // Through catchUp, which waits for what is being changed here at the same moment.
    c.onmessage = () => { if (showingRef.current === 'mine') void catchUp().catch(() => {}); else void load(showingRef.current) }
    return () => { channel.current = null; c.close() }
  }, [load, catchUp])
  const show = useCallback((s: Showing) => { writeJson(SHOWING_KEY, s); haltRef.current(); abort.current?.abort(); void load(s) }, [load])
  const updateSettings = useCallback((patch: Partial<Settings>) => { setSettings((s) => { const next = { ...s, ...patch }; saveSettings(next); return next }) }, [])
  const { halt, ...library } = useOpenLibrary({ store, asking, online, free: ready && !reading, mine: ready && showing === 'mine', settings, libRef, showingRef, nowRef, change, toast, updateSettings })
  haltRef.current = halt
  const { looking, lookUpRest } = library
  useBusy(!!reading || !!looking || (!!library.author && !library.author.quiet))

  /* ── Notion ──────────────────────────────────────────────────────────── */
  const linked = connected(settings) || !!givenLink
  const link = useMemo(() => givenLink ?? linkTo(settings.notionToken, settings.notionPage), [givenLink, settings.notionToken, settings.notionPage])
  const syncing = useRef(false)
  const again = useRef(false)
  const syncRef = useRef<() => Promise<void>>(async () => {})
  const known = useRef<{ link: Link; ids: Ids; said: string } | null>(null)
  const coverAt = useRef(new Map<string, string>())
  const syncNow = useCallback(async () => {
    if (!linked || showingRef.current !== 'mine') return
    if (syncing.current) { again.current = true; return }
    syncing.current = true
    const mine = (fn: (l: Library) => Library) => change(fn, 'mine')
    try { await oneTab(async (signal) => {
      do {
        again.current = false
        await catchUp()
        setSync((s) => ({ state: 'busy', refused: s.refused }))
        // Asked for each time: another device may have read the Kobo since.
        known.current = { link, ...(await setUp(link)) }
        const { ids } = known.current
        const was = await store.get<string>(SENT_TO)
        // Databases made anew are as empty as another page: what isn't there wasn't deleted.
        const tables = await store.get<Partial<Ids>>(SENT_TABLES)
        const other = was && was !== link.page ? WHICH : WHICH.filter((w) => tables?.[w] && tables[w] !== ids[w])
        if (other.length && !(await mine((l) => elsewhere(l, other)))) throw new Error('This device has no room left for your books.')
        if (was !== link.page) await store.set(SENT_TO, link.page)
        await store.set(SENT_TABLES, ids)
        const got = await pull(link, ids, libRef.current, known.current.said, dayOf(nowRef.current()))
        // A book that goes on under the id it has in Notion takes its picture along.
        for (const [old, id] of adopted(libRef.current, got.books)) { const pic = await store.get<Blob>(cover(old)); if (pic) { await store.set(cover(id), pic); await store.del(cover(old)) } }
        if (!(await mine((l) => { const next = behind(absorb(l, got)); const goal = later(next.goal, readGoal(known.current?.said ?? '')); return goal === next.goal ? next : { ...next, goal } }))) throw new Error('This device has no room left for your books.')
        if (got.twins?.length) await discard(link, got.twins)
        for (const { book, coverUrl } of got.books) if (coverUrl) coverAt.current.set(book.notionId!, coverUrl)
        // The example may have been opened meanwhile: what is sent is read from where it is kept.
        const kept = async () => (showingRef.current === 'mine' ? libRef.current : (await store.get<Library>(LIBRARY)) ?? EMPTY)
        let now_ = await kept()
        const refused = await push(link, ids, {
          signal,
          library: () => (showingRef.current === 'mine' ? libRef.current : now_),
          bookSent: (id, nid, sent) => { const f = (l: Library) => ({ ...l, books: nid ? l.books.map((b) => (b.id === id ? markBook(b, nid, sent) : b)) : l.books.filter((b) => b.id !== id) }); now_ = f(now_); void mine(f) },
          noteSent: (id, nid, sent) => { const f = (l: Library) => ({ ...l, notes: nid ? l.notes.map((n) => (n.id === id ? markNote(n, nid, sent) : n)) : l.notes.filter((n) => n.id !== id) }); now_ = f(now_); void mine(f) },
          wantSent: (id, nid, sent) => { const f = (l: Library) => ({ ...l, wants: nid ? l.wants.map((w) => (w.id === id ? markWant(w, nid, sent) : w)) : l.wants.filter((w) => w.id !== id) }); now_ = f(now_); void mine(f) },
          cover: async (id) => (await store.get<Blob>(cover(id))) ?? null,
          onProgress: (done, total) => setSync((s) => ({ ...s, state: 'busy', done, total })),
        })
        const { reading: r, books, goal } = await kept()
        let said = withGoal(known.current.said)
        if (r) {
          const words = sayRead(r.at, books.filter((b) => !b.gone).length)
          const before = readSaid(said)
          if (!before || before.at.slice(0, 16) <= r.at.slice(0, 16)) said = words
        }
        // The goal is said there too, so that every device has it.
        said = withGoal(said, goal)
        if (said !== known.current.said) await tell(link, ids, said)
        setSync({ state: 'idle', refused })
      } while (again.current)
    })
    } catch (e) {
      known.current = null
      // This tab slept, and another one went on: what is left is done when its turn comes again.
      if (tookOver(e)) again.current = true
      else setSync((s) => ({ state: 'failed', error: message(e), refused: s.refused }))
    } finally {
      syncing.current = false
      // Asked for in the moment after the last look, and before this was let go: it would have waited for the next change.
      if (again.current) { again.current = false; void syncRef.current() }
    }
  }, [linked, link, change, store, catchUp])
  syncRef.current = syncNow
  const unsent = useMemo(() => countUnsent(lib), [lib])
  useEffect(() => { if (!linked) setSync({ state: 'off', refused: [] }) }, [linked])
  useEffect(() => { if (ready && linked && online && showing === 'mine') void syncNow() }, [ready, linked, online, showing, syncNow])
  // Left open for hours or days, as a phone does: today is another day, and the computer may have read the Kobo.
  useComeBack(now, () => { if (ready && linked && online && showing === 'mine') void syncNow() })
  const stuck = sync.refused.length
  useEffect(() => {
    // What Notion refused is not sent again by itself. While books are being opened, one sending at the end does for all.
    if (!ready || !linked || !online || showing !== 'mine' || unsent <= stuck || looking || reading) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AFTER)
    return () => clearTimeout(t)
  }, [ready, linked, online, showing, unsent, stuck, lib, looking, reading, syncNow])

  /* ── Calibre ─────────────────────────────────────────────────────────── */
  const example = useMemo(() => (showing === 'demo' && ready ? demoCalibre(nowRef.current()) : null), [showing, ready])
  const [work, setWork] = useState<Work | null>(null)
  const working = useRef<Work | null>(null)
  const hear = useCallback((f: FromSkill) => void oneTabOf('marginalia:answers', async () => {
    if (showingRef.current !== 'mine') return
    working.current = f.work
    setWork(f.work)
    await catchUp()
    const { news } = takeAnswers(libRef.current, f.answers)
    if (news.length && (await change((l) => takeAnswers(l, f.answers).library, 'mine'))) toast(answerWords(news))
  }).catch((e: unknown) => { if (!tookOver(e)) throw e }), [catchUp, change, toast])
  const calibre = useCalibre({
    store, on: ready && showing === 'mine', there, example, now, toast,
    named: useCallback((name: string) => updateSettings({ calibre: name }), [updateSettings]),
    take: useCallback((books) => { if (applyCalibre(libRef.current, books) !== libRef.current) void change((l) => applyCalibre(l, books), 'mine') }, [change]), hear,
  })
  const calibreRef = useRef(calibre)
  calibreRef.current = calibre
  // A backup put back, or another device's reading: what Calibre says of those books is said again.
  useEffect(() => { if (ready && showing === 'mine' && !reading && calibre.shelf) { const { books } = calibre.shelf; if (applyCalibre(libRef.current, books) !== libRef.current) void change((l) => applyCalibre(l, books), 'mine') } }, [ready, showing, reading, calibre.shelf, lib.books.length, change])

  /* ── the Kobo ────────────────────────────────────────────────────────── */
  const reveal = (id: string) => { const u = urls.current.get(id); if (u) URL.revokeObjectURL(u); urls.current.delete(id) }
  /** False when it was not to be believed, and nothing was changed. `quiet`: nobody asked for this reading, so it asks nothing. */
  const takeIn = useCallback(async (from: FromKobo, starts: Starts, where: Showing, quiet: boolean): Promise<boolean> => {
    const library = where === 'mine' ? calibreRef.current.shelf?.books : undefined
    const found = { ...from, starts, library }
    const at = nowRef.current()
    const { reading: r, missing } = mergeReading(libRef.current, found, at)
    if (looksWrong(missing.length, libRef.current.books.filter((b) => !b.gone).length)) {
      if (quiet) { toast(`${plural(missing.length, 'book')} ${missing.length === 1 ? 'is' : 'are'} missing from this Kobo, so nothing was changed. Press Read the Kobo to decide what to do.`); return false }
      if (!(await ask({ title: `${plural(missing.length, 'book')} ${missing.length === 1 ? 'is' : 'are'} missing from this Kobo`, message: 'Is this the right Kobo, with all its books on it? If so, the missing ones stay in the app, marked as no longer on the Kobo. If not, nothing changes.', yes: missing.length === 1 ? 'Yes, it’s gone' : 'Yes, they’re gone', no: 'No, change nothing' }))) return false
    }
    if (!(await change((l) => mergeReading(l, found, at).library, where))) return false
    if (found.kobo.unmarked) toast({ message: 'Your highlights couldn’t be read this time. The notes already here are safe.', tone: 'danger' })
    if (r.news.length || !quiet) toast(r.first ? `All done: ${plural(r.books, 'book')} and ${plural(r.notes, 'note')}.` : newsLine(r))
    return true
  }, [ask, change, toast])
  /** The books' own files: once each, and again only when the file is another. */
  const openBooks = useCallback(async (d: Device, from: FromKobo, starts: Starts, signal: AbortSignal) => {
    const byKobo = new Map(libRef.current.books.map((b) => [b.kobo, b]))
    const wanted: { b: Book; k: FromKobo['kobo']['books'][number]; file: File | null }[] = []
    for (const k of from.kobo.books) {
      signal.throwIfAborted()
      const b = byKobo.get(k.id)
      const path = fileOf(k.id)
      const file = b && path ? await d.file(path) : null
      // A beginning that was only small print is looked for again (lib/openings.ts); after that it is either right or gone.
      if (b && (b.bytes === undefined || (file && file.size !== b.bytes) || (file && b.begins && !openingOf(b)))) wanted.push({ b, k, file })
    }
    const have = new Set(await store.keys())
    let ready_: ((l: Library) => Library)[] = []
    const keep = async () => { const fs = ready_; ready_ = []; if (fs.length) { await store.set(STARTS, starts); await change((l) => fs.reduce((x, f) => f(x), l), 'mine') } }
    try {
      for (const [i, { b, k, file }] of wanted.entries()) {
        signal.throwIfAborted()
        setReading({ what: 'books', done: i, total: wanted.length, name: b.title })
        let f: Awaited<ReturnType<typeof readFile>> = null
        let shut = false
        try { f = file && (await readFile(file, k.format)); shut = !!file && !f && (k.format === 'EPUB' || k.format === 'Comic') } catch {
          if (!(await d.alive())) throw new Unplugged()
          // A book that can't be opened is still a book: its title and its place are in the database.
          shut = true
        }
        // A drive that is gone answers "no such file" just as well.
        if (!file && fileOf(k.id) && !(await d.alive())) throw new Unplugged()
        const pic = f?.cover ?? await koboCover(d, k.imageId)
        let pictured = false
        if (pic) try { await store.set(cover(b.id), await resizePhoto(pic, { maxEdge: 640 })); reveal(b.id); pictured = true } catch { /* a picture that can't be opened leaves the drawn jacket */ }
        if (f?.starts?.length) starts[k.id] = f.starts
        const marks = from.kobo.notes.filter((n) => n.book === k.id)
        const size = file?.size ?? 0
        ready_.push((l) => {
          const next = applyFile(l, b.id, f, size, starts[k.id] ?? [], marks, k.bookmark)
          return { ...next, books: next.books.map((x) => (x.id === b.id ? clean({ ...x, unread: shut || undefined, ...(pictured ? { hasCover: true, unsent: { ...x.unsent, cover: true as const } } : {}) }) : x)) }
        })
        if (ready_.length >= AT_ONCE) await keep()
      }
    } finally { await keep() }
    // Covers the browser threw away are read again.
    for (const k of from.kobo.books) {
      const b = byKobo.get(k.id)
      if (!b?.hasCover || have.has(cover(b.id)) || wanted.some((w) => w.b.id === b.id)) continue
      signal.throwIfAborted()
      const pic = await koboCover(d, k.imageId)
      if (pic) try { await store.set(cover(b.id), await resizePhoto(pic, { maxEdge: 640 })); reveal(b.id) } catch { /* the drawn jacket stays */ }
    }
  }, [change, store])

  const read = useCallback(async (get: () => Promise<Device | null>, quiet = false) => {
    if (abort.current) return
    const stop = new AbortController()
    abort.current = stop
    const where = showingRef.current
    try {
      if (where === 'demo') {
        setReading({ what: 'kobo', done: 0, total: 0, name: '' })
        await new Promise((r) => setTimeout(r, given ? 0 : 900))
        stop.signal.throwIfAborted()
        const { device, kobo, calibre, starts } = demoFound(3, nowRef.current())
        await takeIn({ device, kobo, calibre }, starts, where, quiet)
        await change(demoOpened, where)
        return
      }
      const d = await get()
      if (!d) return
      setReading({ what: 'kobo', done: 0, total: 0, name: '' })
      const from = await readDevice(d)
      if (d.handle) await store.set(DRIVE, d.handle).catch(() => {})
      if (showingRef.current !== 'mine') return
      const starts = (await store.get<Starts>(STARTS)) ?? {}
      if (!(await takeIn(from, starts, 'mine', quiet))) return
      await calibreRef.current.sentIs(from.calibre)
      if (!d.whole) { if (!quiet) toast('Everything is here except covers, lengths and subjects. Those need the whole drive.'); return }
      await openBooks(d, from, starts, stop.signal)
      if (settingsRef.current.askLibrary) void lookUpRest(true)
    } catch (e) {
      if (stop.signal.aborted) { if (showingRef.current === where) toast('Stopped. What’s here so far is saved, and next time it picks up from this point.') }
      else if (e instanceof Unplugged) toast({ message: 'The Kobo came unplugged. What’s here so far is saved. Connect it again to finish.', tone: 'danger' })
      else if (!quiet) toast({ message: e instanceof NotAKobo ? e.message : `The Kobo couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [change, given, lookUpRest, openBooks, store, takeIn, toast])

  const pickIt = useCallback(() => read(pickKobo), [read])
  const readIt = useCallback(async (files?: FileList) => {
    // Forgotten on the desk: say so, and don't open a window to choose a drive in.
    if (!files && showingRef.current === 'mine' && !abort.current && (await askThere()) === 'away') {
      toast({ message: 'Can’t find the Kobo. Is it connected, and did you tap Connect on its screen? If so, its drive letter may have changed.', tone: 'danger', actionLabel: 'Choose the drive', onAction: () => void pickIt() })
      return
    }
    // The input empties itself once this returns, so the files are taken now.
    const picked = files && fromFiles([...files])
    await read(async () => {
      if (picked) return picked
      const h = await store.get<FileSystemDirectoryHandle>(DRIVE).catch(() => undefined)
      return h && (await allowed(h)) ? fromHandle(h) : pickKobo()
    })
  }, [askThere, pickIt, read, store, toast])
  // The Kobo is there and the browser needn't ask: read it without being told to, once each time it is connected.
  useReadsItself({ store, key: DRIVE, on: ready && showing === 'mine' && settings.autoRead, there, last: () => libRef.current.reading?.at, now, hold: () => !!abort.current || showingRef.current !== 'mine', read: (h) => read(async () => fromHandle(h), true) })
  const stopReading = useCallback(() => abort.current?.abort(), [])

  /* ── what you change ─────────────────────────────────────────────────── */
  const say = useCallback((id: string, patch: Partial<Mine>) => void change((l) => ({ ...l, books: l.books.map((b) => (b.id === id ? { ...b, mine: clean({ ...b.mine, ...patch }), unsent: { ...b.unsent, mine: true as const } } : b)) })), [change])
  const changeNote = useCallback((id: string, patch: Partial<Pick<Note, 'star' | 'later'>>) => void change((l) => ({ ...l, notes: l.notes.map((n) => (n.id === id ? clean({ ...n, ...patch, unsent: true as const, edited: true as const }) : n)) })), [change])
  /** What you say of several books at once, and what it was before. */
  const sayAll = useCallback((patches: Map<string, Partial<Mine>>, said: string) => {
    const was = new Map(libRef.current.books.filter((b) => patches.has(b.id)).map((b) => [b.id, b.mine]))
    const put = (of: (b: Book) => Mine | undefined) => void change((l) => ({ ...l, books: l.books.map((b) => { const m = of(b); return m ? clean({ ...b, mine: clean(m), ...(m.fine || b.mine.fine ? { fine: undefined } : {}), unsent: { ...b.unsent, mine: true as const } }) : b }) }))
    put((b) => (patches.has(b.id) ? { ...b.mine, ...patches.get(b.id) } : undefined))
    // Only what was changed goes back: a word you added meanwhile stays.
    if (said) toast({ message: said, actionLabel: 'Undo', onAction: () => put((b) => { const w = was.get(b.id); return w && { ...b.mine, ...Object.fromEntries(Object.keys(patches.get(b.id)!).map((k) => [k, w[k as keyof Mine]])) } }) })
  }, [change, toast])
  const fine = useCallback((b: Book, ts: Trouble[], on: boolean) => {
    const rest = fineOf(b).filter((x) => !ts.includes(x))
    const next = on ? TROUBLES.filter((x) => ts.includes(x) || rest.includes(x)) : rest
    sayAll(new Map([[b.id, { fine: next.length ? next : undefined }]]), on ? `${b.title} is fine, then` : '')
  }, [sayAll])
  const putOn = useCallback((jobs: { id: string; what: Trouble[]; note?: string }[], said: string) => {
    const byId = new Map(libRef.current.books.map((b) => [b.id, b]))
    sayAll(new Map(jobs.flatMap(({ id, what, note }) => {
      const f = byId.get(id)?.mine.fix
      // Changed while the skill may be at it, it is still the same asking. One that is over, or came back, is asked anew.
      return byId.has(id) ? [[id, { fix: makeFix({ what, note, since: f && !f.said && !f.done ? f.since : askedAt(nowRef.current(), f) }) }] as const] : []
    })), said)
  }, [sayAll])
  const askAgain = useCallback((b: Book) => { const f = b.mine.fix; if (f) putOn([{ id: b.id, what: f.what, note: f.note }], 'Ready for the skill again') }, [putOn])
  const takeOff = useCallback((bs: Book[], said: string) => sayAll(new Map(bs.map((b) => [b.id, { fix: undefined }])), said), [sayAll])
  // What has come right is ticked off, whoever did it. Not while the books are still being opened: half of them look wrong then.
  useEffect(() => {
    if (!ready || reading || sync.state === 'busy') return
    const { done } = settle(lib, today, showing === 'mine')
    if (!done.length) return
    void change((l) => settle(l, today, showing === 'mine').library)
    toast(doneWords(done))
  }, [lib, ready, reading, sync.state, today, showing, change, toast])
  const setGoal = useCallback((g: Pick<Goal, 'of' | 'n'>) => { void change((l) => ({ ...l, goal: { ...g, on: nowRef.current().toISOString() } })).then((kept) => { if (kept) void syncNow() }) }, [change, syncNow])
  const want = useCallback((w: Pick<Want, 'title' | 'author'> & Partial<Want>) => { const next = newWant(w, dayOf(nowRef.current()), String(nowRef.current().getTime())); void change((l) => ({ ...l, wants: [...l.wants, next] })) }, [change])
  const wantAll = useCallback((ws: (Pick<Want, 'title' | 'author'> & Partial<Want>)[], said: string) => {
    const next = ws.map((w) => newWant(w, dayOf(nowRef.current()), String(nowRef.current().getTime())))
    const ids = new Set(next.map((w) => w.id))
    void change((l) => ({ ...l, wants: [...l.wants, ...next] }))
    toast({ message: said, actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, wants: l.wants.map((x) => (ids.has(x.id) ? { ...x, dropped: true as const } : x)) })) })
  }, [change, toast])
  const changeWant = useCallback((id: string, patch: Partial<Want>) => void change((l) => ({ ...l, wants: l.wants.map((w) => (w.id === id ? clean({ ...w, ...patch, unsent: true as const }) : w)) })), [change])
  const unwant = useCallback((w: Want) => {
    void change((l) => ({ ...l, wants: l.wants.map((x) => (x.id === w.id ? { ...x, dropped: true as const } : x)) }))
    // Its row may be gone from Notion by the time it is wanted back: then it gets another.
    toast({ message: `${w.title} is off your list`, actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, wants: l.wants.some((x) => x.id === w.id) ? l.wants.map((x) => (x.id === w.id ? clean({ ...x, dropped: undefined }) : x)) : [...l.wants, clean({ ...w, notionId: undefined, unsent: true as const })] })) })
  }, [change, toast])
  const putAway = useCallback((books: Set<string>, notes: Set<string>, said: string) => {
    void change((l) => ({ ...l, books: l.books.map((b) => (books.has(b.id) ? { ...b, dropped: true as const } : b)), notes: l.notes.map((n) => (notes.has(n.id) ? { ...n, dropped: true as const } : n)) }))
    const kept = { books: libRef.current.books.filter((b) => books.has(b.id)), notes: libRef.current.notes.filter((n) => notes.has(n.id)) }
    toast({ message: said, actionLabel: 'Undo', onAction: () => void change((l) => {
      const [hb, hn] = [new Set(l.books.map((b) => b.id)), new Set(l.notes.map((n) => n.id))]
      // Its row may be gone from Notion by now: then it gets another.
      return {
        ...l,
        books: [...l.books.map((b) => (books.has(b.id) ? clean({ ...b, dropped: undefined }) : b)), ...kept.books.filter((b) => !hb.has(b.id)).map((b) => clean({ ...b, dropped: undefined, notionId: undefined, unsent: { facts: true as const, mine: true as const, ...(b.hasCover ? { cover: true as const } : {}) } }))],
        notes: [...l.notes.map((n) => (notes.has(n.id) ? clean({ ...n, dropped: undefined }) : n)), ...kept.notes.filter((n) => !hn.has(n.id)).map((n) => clean({ ...n, dropped: undefined, notionId: undefined, unsent: true as const }))],
      }
    }) })
  }, [change, toast])
  const forget = useCallback((b: Book) => putAway(new Set([b.id]), new Set(libRef.current.notes.filter((n) => n.book === b.id).map((n) => n.id)), `${b.title} forgotten`), [putAway])
  const forgetNotes = useCallback((ns: Note[]) => putAway(new Set(), new Set(ns.map((n) => n.id)), ns.length === 1 ? 'Note forgotten' : `${ns.length} notes forgotten`), [putAway])

  /* ── covers ──────────────────────────────────────────────────────────── */
  const coverOf = useCallback(async (b: Book): Promise<string | null> => {
    const had = urls.current.get(b.id)
    if (had) return had
    if (showingRef.current === 'demo' || !b.hasCover) return null
    let blob = await store.get<Blob>(cover(b.id)).catch(() => undefined)
    const at = b.notionId ? coverAt.current.get(b.notionId) : undefined
    if (!blob && at) {
      const res = await fetch(`/api/notion-photo-proxy?url=${encodeURIComponent(at)}`).catch(() => null)
      if (res?.ok) { blob = await res.blob(); await store.set(cover(b.id), blob).catch(() => {}) }
    }
    if (!blob) return null
    const url = urls.current.get(b.id) ?? URL.createObjectURL(blob)
    urls.current.set(b.id, url)
    return url
  }, [store])
  const coverNow = useCallback((id: string) => (showingRef.current === 'demo' ? null : urls.current.get(id) ?? null), [])
  const booksRef = useRef(lib.books)
  booksRef.current = lib.books
  useEffect(() => {
    if (!ready || reading) return undefined
    let here = true
    void lightUp(showing === 'mine' ? store : null, booksRef.current, cover, () => here)
    return () => { here = false }
  }, [ready, showing, reading, lib.books.length, store])

  const reload = useCallback(() => { setSettings(loadSettings()); return load(showingRef.current) }, [load])
  const erase = useCallback(async () => {
    abort.current?.abort(); haltRef.current(true)
    const keys = await store.keys()
    await store.replace(showingRef.current === 'demo' ? [DEMO] : keys.filter((k) => k !== DEMO), [])
    if (showingRef.current === 'mine') { known.current = null; calibreRef.current.reset(); urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current.clear() }
    await load(showingRef.current)
  }, [store, load])

  // What is only waiting to be taken out of Notion is no longer on any screen.
  const shown = useMemo<Library>(() => ({ ...lib, books: lib.books.filter((b) => !b.dropped), notes: lib.notes.filter((n) => !n.dropped), wants: lib.wants.filter((w) => !w.dropped) }), [lib])
  const { shelf, sent } = calibre
  const setApart = useMemo(() => (shelf ? apart(shown, shelf.books, sent) : null), [shown, shelf, sent])
  const record = useMemo(() => (shelf ? matcher(shelf.books) : null), [shelf])
  // The example's records aren't in anybody's Calibre: there it can only be searched for.
  const numberOf = useCallback((b: Book) => record?.(b)?.id, [record])
  const calibreLink = useCallback((b: Pick<Book, 'title' | 'author' | 'uuid' | 'isbn'>) => inCalibre(settings.calibre, b, showing === 'mine' ? record?.(b) : undefined), [record, settings.calibre, showing])
  const aside = useMemo(() => (setApart ? matcher(setApart.only.map((x) => x.c)) : null), [setApart])
  const onlyThere = useCallback((b: { title: string; author: string }) => !!aside?.(b), [aside])
  const value: Marginalia = {
    calibre, apart: setApart, calibreLink, onlyThere, record: numberOf, fine, putOn, askAgain, takeOff, work: showing === 'mine' ? work : null,
    lib: shown, ready, today, showing, show, settings, updateSettings, readIt, pickIt, there, askThere, reading, stopReading, ...library, setGoal, say, sayAll, changeNote, forget, forgetNotes, want, wantAll, changeWant, unwant,
    coverOf, coverNow, sync, syncNow, unsent: linked && showing === 'mine' ? unsent : 0, online, toast, toasts, ask, question, store, asking, reload, erase,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
