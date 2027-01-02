import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, type ToastInput } from '../../ds'
import { resizePhoto } from '../../shared/photo'
import { useBusy } from '../../shared/busy'
import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { useConfirm, type OpenQuestion, type Question } from '../../shared/useConfirm'
import { useComeBack } from '../../shared/useComeBack'
import { useOnline } from '../../shared/useOnline'
import { useReadsItself } from '../../shared/useReadsItself'
import { oneTab as oneTabOf, tookOver } from '../../shared/oneTab'
import { buildDemo, demoArrivals, demoFound, demoPublished } from '../data/demo'
import { EMPTY, type Album, type Library, type Reading, type Todo, type Trouble } from '../domain'
import { newsWords, takeAnswers, type FromSkill, type Work } from '../lib/answers'
import { alreadyFiled, jobFor, joined, readArrivals, seriesToVA, takeUp, weigh, type Acted, type Arrival, type Weighed } from '../lib/arrivals'
import { absent, checklist, twiceOver, TROUBLE } from '../lib/checks'
import { albumKey, dayOf, forgetLeft, looksWrong, mergeAlbum, mergePublished, mergeReading, reunite, settle, sortedOut } from '../lib/merge'
import { useConnected } from './connected'
import { lightUp } from './lights'
import { MUSIC, useMusicFolder, type Folder, type Taken } from './musicFolder'
import { room } from '../lib/room'
import { askPublished, Busy, type Asking } from '../lib/published'
import type { NewTodo } from '../lib/suggest'
import { list, plural } from '../lib/words'
import { scanPlayer, Unplugged, type Found, type HeardBefore, type Progress } from '../lib/scan'
import { allowed, atHand, canRemember, folderOf, fromHandle, fromList, notThePlayer, pickFolder, reopen, type Picked, type SourceFile, type There } from '../lib/source'
import { CHANNEL, DB, LIBRARY } from '../store/backup'
import { absorb, countUnsent, discard, elsewhere, linkTo, markAlbum, markTodo, pull, push, readSaid, sayRead, setUp, tell, WHICH, type Ids, type Link, type Refused } from '../store/notion'
import { connected, loadSettings, saveSettings, SHOWING_KEY, type Settings } from '../store/settings'

export type Showing = 'demo' | 'mine'
const DEMO = 'demo-library'
/** The Notion page this library was last sent to. */
const SENT_TO = 'sent-to'
/** The databases they were sent to: another id is another, empty database. */
const SENT_TABLES = 'sent-tables'
const HEARD = 'heard'
/** Set once every file has been read, the ones Chrome hides included. */
const SAW_ALL = 'saw-all'
/** Which files in the music folder have been acted on, and which of the skill's answers were heard. */
const ACTED = 'music:acted'
const ANSWERED = 'music:answered'
/** Albums compared at a time: well inside the fifty questions in five seconds that Deezer allows. */
const ASK_AT_ONCE = 3
/** What `reading.name` says while the pictures are taken in, after the last file. */
export const COVERS = 'covers'
const cover = (id: string) => `cover:${id}`
const keyOf = (s: Showing) => (s === 'demo' ? DEMO : LIBRARY)

export type SyncState = { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number }
/** What you wrote over a release's names before it went on the list. */
export type Edit = Partial<Pick<Arrival, 'artist' | 'title' | 'year' | 'category'>>
/** What came of looking at one finding again. */
export type Outcome = { solved: boolean; said: string }
/** `player`: what a reading of the player on the way found settled, or null when it couldn't be read just then. */
export interface NewFiles { arrivals: Arrival[]; unreadable: string[]; player?: string[] | null }

interface Notes {
  lib: Library
  ready: boolean
  today: string
  showing: Showing
  show: (s: Showing) => void
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** Read the player. `files` come from a plain folder picker where the browser can't remember a folder. */
  readPlayer: (files?: FileList) => Promise<void>
  /** Another folder than last time. */
  pickPlayer: () => Promise<void>
  /** Is the player connected? Null when there is no telling. */
  there: There | null
  askThere: () => Promise<There | null>
  /** Has every file been read once, so that none can be hidden without our knowing? */
  sawAll: boolean
  reading: Progress | null
  stopReading: () => void
  /** The files of an album, while the player that was read is still open in this visit. */
  filesOf: (a: Album) => SourceFile[]
  newFiles: NewFiles | null
  checkNew: (files?: FileList) => Promise<void>
  clearNew: () => void
  /** The music folder, which is looked at while the app is open. Null where that can't be: the demo, a phone, another browser. */
  folder: Folder | null
  askFolder: () => Promise<void>
  /** The skill at work, as far as its file says. */
  work: Work | null
  /** Put releases on the list: each joins the job that waited for it, or gets one of its own. */
  putOn: (xs: Weighed[]) => void
  editNew: (id: string, edit: Edit) => void
  /** Look at one finding again: only that album is read. Null when it couldn't be, and then a toast has said why. */
  recheck: (a: Album, trouble: Trouble) => Promise<Outcome | null>
  /** The finding being looked at, "album id trouble". */
  rechecking: string | null
  /** Ask for the published track lists of these albums. */
  lookUp: (albums: Album[]) => Promise<void>
  looking: { done: number; total: number; /** Being asked about now. */ name: string; /** The catalogue turns us away, and is asked again. */ busy: boolean } | null
  stopLooking: () => void
  setNote: (id: string, note: string) => void
  setFine: (id: string, trouble: Trouble, fine: boolean) => void
  saveTodo: (t: Todo) => void
  addTodo: (t: Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>) => Todo
  dropTodo: (t: Todo | Todo[]) => void
  /** Several at once, with one Undo. */
  addTodos: (ts: NewTodo[]) => void
  coverOf: (a: Album) => Promise<string | null>
  coverNow: (id: string) => string | null
  sync: SyncState
  syncNow: () => Promise<void>
  unsent: number
  online: boolean
  toast: (t: ToastInput | string) => void
  toasts: ReturnType<typeof useToastStack>
  ask: (q: Question) => Promise<boolean>
  question: OpenQuestion | null
  /** This device's library, wherever it now is on screen. */
  store: KeyValueStore
  reload: () => Promise<void>
  erase: () => Promise<void>
}

const Ctx = createContext<Notes | null>(null)
export function useNotes(): Notes { const v = useContext(Ctx); if (!v) throw new Error('useNotes outside its provider'); return v }

export interface ProviderProps { children: ReactNode; store?: KeyValueStore; now?: () => Date; link?: Link; /** How the catalogue is asked, for tests. */ asking?: Asking }

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')
const SYNC_AFTER = 1500
const oneTab = (fn: (signal: AbortSignal) => Promise<void>, what = 'sync') => oneTabOf(`liner-notes:${what}`, fn)

export function NotesProvider({ children, store: given, now = () => new Date(), link: givenLink, asking }: ProviderProps) {
  const store = useMemo(() => given ?? indexedDbStore(DB), [given])
  const [settings, setSettings] = useState(loadSettings)
  const [showing, setShowing] = useState<Showing>('demo')
  const showingRef = useRef(showing)
  const [lib, setLib] = useState<Library>(EMPTY)
  const libRef = useRef(lib)
  const [ready, setReady] = useState(false)
  const [reading, setReading] = useState<Progress | null>(null)
  const [sawAll, setSawAll] = useState(true)
  const [newFiles, setNewFiles] = useState<NewFiles | null>(null)
  const [work, setWork] = useState<Work | null>(null)
  const [rechecking, setRechecking] = useState<string | null>(null)
  const [looking, setLooking] = useState<Notes['looking']>(null)
  const [sync, setSync] = useState<SyncState>({ state: 'off', refused: [] })
  const [ask, question] = useConfirm()
  const online = useOnline()
  const toasts = useToastStack()
  const { push: pushToast } = toasts
  const toast = useCallback((t: ToastInput | string) => { pushToast(typeof t === 'string' ? { message: t } : t) }, [pushToast])
  const today = dayOf(now())
  const nowRef = useRef(now)
  nowRef.current = now
  const abort = useRef<AbortController | null>(null)
  /** The skill's run, read at the moment of asking: nothing of ours reads the player while it writes there. */
  const working = useRef<Work | null>(null)
  const { there, ask: askThere } = useConnected(store, ready && showing === 'mine', !!reading || !!rechecking)
  const open = useRef(new Map<string, SourceFile[]>())
  const urls = useRef(new Map<string, string>())
  const lookAbort = useRef<AbortController | null>(null)
  const edits = useRef(new Map<string, Edit>())
  useBusy(!!reading || !!looking || !!rechecking)

  /* ── the library ─────────────────────────────────────────────────────── */
  const channel = useRef<BroadcastChannel | null>(null)
  const made = useRef(0)
  /** What is kept, with what another tab has put there: its word of it may still be on the way. */
  const catchUp = useCallback(async () => {
    for (let n = -1; n !== made.current;) {
      n = made.current
      // Written back as it is, so that it waits for the changes still being written.
      const l = await store.update<Library>(LIBRARY, (x) => x ?? EMPTY)
      if (showingRef.current !== 'mine') return
      // The same list in new clothes is no news: whoever acts on a change of the list would start over, without end.
      if (n === made.current && JSON.stringify(l) !== JSON.stringify(libRef.current)) { libRef.current = l; setLib(l) }
    }
  }, [store])
  /** False when it couldn't be kept, and then a message has said so. */
  const change = useCallback(async (fn: (l: Library) => Library, where = showingRef.current): Promise<boolean> => {
    if (where === showingRef.current) { made.current += 1; libRef.current = fn(libRef.current); setLib(libRef.current) }
    try {
      await store.update<Library>(keyOf(where), (l) => fn(l ?? EMPTY))
      channel.current?.postMessage('changed')
      return true
    } catch (e) { toast({ message: `That couldn’t be kept on this device: ${message(e)}`, tone: 'danger' }); return false }
  }, [store, toast])

  const load = useCallback(async (s: Showing) => {
    let l = await store.get<Library>(keyOf(s))
    if (!l && s === 'demo') { l = buildDemo(nowRef.current()); await store.set(DEMO, l) }
    showingRef.current = s
    libRef.current = l ?? EMPTY
    setLib(libRef.current)
    setShowing(s)
    setSawAll(s === 'demo' || !canRemember() || !!(await store.get<boolean>(SAW_ALL)))
    if (s === 'mine' && reunite(libRef.current) !== libRef.current) await change(reunite, s)
    if (forgetLeft(libRef.current) !== libRef.current) await change(forgetLeft, s)
    if (s === 'mine' && seriesToVA(libRef.current) !== libRef.current) await change(seriesToVA, s)
    setReady(true)
  }, [store, change])
  useEffect(() => {
    let here = true
    void (async () => {
      const chosen = readJson<unknown>(SHOWING_KEY, null)
      const own = await store.get<Library>(LIBRARY).catch(() => undefined)
      // A first visit opens on the demo, so the app is never an empty page.
      const s: Showing = chosen === 'demo' || chosen === 'mine' ? chosen : own?.albums.length || own?.todos.length || connected(loadSettings()) ? 'mine' : 'demo'
      if (here) await load(s)
    })().catch((e) => { toast({ message: message(e), tone: 'danger' }); setReady(true) })
    return () => { here = false }
  }, [load, store, toast])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const c = new BroadcastChannel(CHANNEL)
    channel.current = c
    c.onmessage = () => { void load(showingRef.current) }
    return () => { channel.current = null; c.close() }
  }, [load])
  const show = useCallback((s: Showing) => { writeJson(SHOWING_KEY, s); setNewFiles(null); setWork(null); edits.current.clear(); lookAbort.current?.abort(); open.current.clear(); void load(s) }, [load])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => { const next = { ...s, ...patch }; saveSettings(next); return next })
  }, [])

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
        // Asked for each time: another device may have read the player since.
        known.current = { link, ...(await setUp(link)) }
        const { ids } = known.current
        const was = await store.get<string>(SENT_TO)
        // Databases made anew are as empty as another page: what isn't there wasn't deleted.
        const tables = await store.get<Partial<Ids>>(SENT_TABLES)
        const other = was && was !== link.page ? WHICH : WHICH.filter((w) => tables?.[w] && tables[w] !== ids[w])
        if (other.length && !(await mine((l) => elsewhere(l, other)))) throw new Error('This device has no room left for your albums.')
        if (was !== link.page) await store.set(SENT_TO, link.page)
        await store.set(SENT_TABLES, ids)
        const got = await pull(link, ids, undefined, libRef.current)
        const said = readSaid(known.current.said)
        // The player was last read here, as far as anyone knows: then what is here is what is on it.
        const reads = (l: Library) => !!l.reading && (!said || said.at <= l.reading.at)
        // Two devices can each have seen one half of an album that moved.
        if (!(await mine((l) => ({ ...forgetLeft(reunite(absorb(l, got, reads(l)))), ...(said && !reads(l) ? { elsewhere: said } : {}) })))) throw new Error('This device has no room left for your albums.')
        await discard(link, got.twins)
        for (const { album, coverUrl } of got.albums) if (coverUrl) coverAt.current.set(album.notionId!, coverUrl)
        // Another library may have been opened meanwhile: what is sent is read from where it is kept.
        const kept = async () => (showingRef.current === 'mine' ? libRef.current : (await store.get<Library>(LIBRARY)) ?? EMPTY)
        let now_ = await kept()
        const refused = await push(link, ids, {
          signal,
          library: () => (showingRef.current === 'mine' ? libRef.current : now_),
          albumSent: (id, nid, sent) => { const f = (l: Library) => ({ ...l, albums: nid ? l.albums.map((a) => (a.id === id ? markAlbum(a, nid, sent) : a)) : l.albums.filter((a) => a.id !== id) }); now_ = f(now_); void mine(f) },
          todoSent: (id, nid, sent) => { const f = (l: Library) => ({ ...l, todos: nid ? l.todos.map((t) => (t.id === id ? markTodo(t, nid, sent) : t)) : l.todos.filter((t) => t.id !== id) }); now_ = f(now_); void mine(f) },
          cover: async (id) => (await store.get<Blob>(cover(id))) ?? null,
          onProgress: (done, total) => setSync((s) => ({ ...s, state: 'busy', done, total })),
        })
        const { reading: r, albums } = await kept()
        if (r) {
          const words = sayRead(r, albums.filter((a) => !a.gone).length)
          const before = readSaid(known.current.said)
          if (words !== known.current.said && (!before || before.at <= r.at)) { await tell(link, ids, words); known.current.said = words }
        }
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
  // Left open for hours or days, as a phone does: today is another day, and the computer may have read the player.
  useComeBack(now, () => { if (ready && linked && online && showing === 'mine') void syncNow() })
  const stuck = sync.refused.length
  useEffect(() => {
    // What Notion refused is not sent again by itself.
    // While track lists come in one by one, one sending at the end does for all of them.
    if (!ready || !linked || !online || showing !== 'mine' || unsent <= stuck || looking) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AFTER)
    return () => clearTimeout(t)
  }, [ready, linked, online, showing, unsent, stuck, lib, looking, syncNow])

  /* ── the player ──────────────────────────────────────────────────────── */
  const reveal = (id: string) => { const u = urls.current.get(id); if (u) URL.revokeObjectURL(u); urls.current.delete(id) }
  const keepCovers = useCallback(async (found: Found, library: Library, r: Reading) => {
    const fresh = new Set([...r.added, ...r.changed.map((c) => c.folder)])
    const have = new Set(await store.keys())
    const wanted = library.albums.flatMap((a) => { const get = found.covers.get(a.folder); return get && (fresh.has(a.folder) || !have.has(cover(a.id))) ? [{ a, get }] : [] })
    for (const [i, { a, get }] of wanted.entries()) {
      setReading({ done: i, total: wanted.length, name: COVERS })
      try {
        const pic = await get()
        if (!pic) continue
        await store.set(cover(a.id), await resizePhoto(new Blob([pic.bytes as BlobPart], { type: pic.type }), { maxEdge: 600 }))
        reveal(a.id)
      } catch { /* a picture that can't be opened leaves the drawn sleeve */ }
    }
  }, [store])

  /** False when it was not to be believed, and nothing was changed. `quiet`: nobody asked for this reading, so it asks nothing and speaks only of news. */
  const takeIn = useCallback(async (found: Found, where: Showing, quiet = false): Promise<boolean> => {
    const known_ = libRef.current
    const { reading: r, library } = mergeReading(known_, found, nowRef.current())
    const wrong = looksWrong(r, known_.albums.filter((a) => !a.gone).length)
    if (wrong && quiet) { toast(`${r.gone.length} albums aren’t on the card that is connected, so nothing was changed. Press Read the player to take a look.`); return false }
    if (wrong && !(await ask({
      title: `${r.gone.length} albums aren’t there`, message: 'Is this the right card, with everything on it? If it is, they’ll be taken off the list. If not, nothing changes.', yes: 'Take them off', no: 'Leave it as it was',
    }))) return false
    // Pictures first: the rows go to Notion as soon as the library changes.
    if (where === 'mine') await keepCovers(found, library, r)
    await change((l) => mergeReading(l, found, new Date(r.at)).library, where)
    const n = found.albums.length
    const waited = new Set(known_.todos.filter((t) => t.state !== 'done').map((t) => t.id))
    const done = library.todos.filter((t) => t.state === 'done' && waited.has(t.id)).length
    const news = [r.added.length && `${r.added.length} new`, r.changed.length && `${r.changed.length} changed`, done && `${plural(done, 'job')} done`].filter(Boolean)
    if (news.length || !quiet) toast(`${plural(n, 'album')} read. ${news.length ? news.join(', ') : 'Nothing new'}.`)
    return true
  }, [ask, change, keepCovers, toast])

  const readFrom = useCallback(async (p: Picked, signal: AbortSignal, quiet = false) => {
    if (p.handle) await store.set('handle:player', p.handle).catch(() => {})
    const before = (await store.get<HeardBefore>(HEARD)) ?? {}
    const found = await scanPlayer(p.files, before, { onProgress: setReading, signal, alive: p.alive, keep: (h) => store.set(HEARD, { ...before, ...h }).catch(() => {}) }, !p.handle)
    open.current = new Map(found.albums.map((a) => [a.folder, p.files.filter((f) => f.path.startsWith(`${a.folder}/`))]))
    if (showingRef.current !== 'mine') return
    if (!(await takeIn(found, 'mine', quiet))) return
    await store.set(HEARD, found.heard)
    if (!p.handle) { await store.set(SAW_ALL, true); setSawAll(true) }
  }, [store, takeIn])

  const read = useCallback(async (get: () => Promise<Picked | null>, quiet = false) => {
    if (abort.current) return
    const stop = new AbortController()
    abort.current = stop
    const where = showingRef.current
    try {
      setReading({ done: 0, total: 0, name: '' })
      if (where === 'demo') {
        const found = demoFound()
        for (let i = 0; i <= 20; i++) { stop.signal.throwIfAborted(); setReading({ done: i * 19, total: 380, name: found.albums[Math.min(i, 19)].folder }); await new Promise((r) => setTimeout(r, given ? 0 : 60)) }
        await takeIn(found, where)
        return
      }
      const p = await get()
      if (!p) return
      const no = notThePlayer(p)
      if (no) { if (!quiet) toast({ message: no, tone: 'danger' }); return }
      await readFrom(p, stop.signal, quiet)
    } catch (e) {
      if (stop.signal.aborted) { if (where === 'mine') toast('Stopped. Nothing was changed, and next time it picks up from here.') }
      else if (e instanceof Unplugged) toast({ message: `The player came unplugged, so nothing was changed. ${e.done.toLocaleString('en-GB')} of ${plural(e.total, 'file')} are done: plug it back in and read again to finish.`, tone: 'danger' })
      else if (!quiet) toast({ message: `The player couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [given, readFrom, takeIn, toast])

  const remembered = useCallback(async (which: 'player' | 'music', skip?: (n: string) => boolean): Promise<Picked | null> => {
    const h = await store.get<FileSystemDirectoryHandle>(`handle:${which}`).catch(() => undefined)
    return (h && (await reopen(h, skip))) || pickFolder(which, skip)
  }, [store])
  const pickPlayer = useCallback(() => read(() => pickFolder('player')), [read])
  const readPlayer = useCallback(async (files?: FileList) => {
    // Forgotten on the desk: say so, and don't open a window to choose a folder in.
    if (!files && showingRef.current === 'mine' && !abort.current && (await askThere()) === 'away') {
      toast({ message: 'The player can’t be found. Is it plugged in? If it is, its drive letter may have changed.', tone: 'danger', actionLabel: 'Choose the drive', onAction: () => void pickPlayer() })
      return
    }
    await read(async () => (files ? fromList(files) : canRemember() ? remembered('player') : null))
  }, [askThere, pickPlayer, read, remembered, toast])
  // The player is there and the browser needn't ask: read it without being told to.
  useReadsItself({ store, key: 'handle:player', on: ready && showing === 'mine' && settings.autoRead, there, last: () => libRef.current.reading?.at, now, hold: () => !!abort.current || !!working.current || showingRef.current !== 'mine', read: (h) => read(() => fromHandle(h), true) })
  const stopReading = useCallback(() => abort.current?.abort(), [])
  const filesOf = useCallback((a: Album) => open.current.get(a.folder) ?? [], [])

  /* ── the music folder ────────────────────────────────────────────────── */
  const stamps = useRef(new Map<string, string>())
  // What you wrote over a name is still meant when the folder is looked at again.
  const edited = (xs: Arrival[]) => xs.map((x) => ({ ...x, ...edits.current.get(x.id) }))
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const take = useCallback((t: Taken) => {
    if (showingRef.current !== 'mine') return
    stamps.current = t.stamps
    setNewFiles((n) => ({ arrivals: edited(t.arrivals), unreadable: t.unreadable, player: n?.player }))
  }, [])
  const hear = useCallback((f: FromSkill) => void oneTab(async () => {
    if (showingRef.current !== 'mine') return
    working.current = f.work
    setWork(f.work)
    await catchUp()
    const heard = (await store.get<string[]>(ANSWERED)) ?? []
    const day = dayOf(nowRef.current())
    const got = takeAnswers(libRef.current, f.answers, heard, day)
    if (got.news.length) await change((l) => takeAnswers(l, f.answers, heard, day).library, 'mine')
    if (JSON.stringify(got.heard) !== JSON.stringify(heard)) await store.set(ANSWERED, got.heard)
    // While it works the list itself shows it. Said once, when it has finished.
    if (got.news.length && !f.work) toast(newsWords(got.news))
  }, 'answers'), [catchUp, change, store, toast])
  const { folder, now: lookNow, ask: askFolder } = useMusicFolder(store, ready && showing === 'mine' && settings.watch, take, hear)

  /** Put back what a list of jobs was before. Only marked, where Notion has a row for it. */
  const undoing = useCallback((was: Todo[], made: string[]) => () => {
    const [old, ids] = [new Map(was.map((t) => [t.id, t])), new Set(made)]
    void change((l) => ({ ...l, todos: l.todos.flatMap((t): Todo[] => { const o = old.get(t.id); return o ? [{ ...o, notionId: t.notionId, unsent: true }] : !ids.has(t.id) ? [t] : t.notionId ? [{ ...t, dropped: true }] : [] }) }))
  }, [change])
  const newJob = useCallback((t: NewTodo): Todo => ({ ...t, id: `t${crypto.randomUUID().slice(0, 13)}`, added: dayOf(nowRef.current()), doneOn: null, result: '', unsent: true }), [])
  const putJobs = useCallback(async (join: Todo[], add: NewTodo[]): Promise<{ made: Todo[]; undo: () => void }> => {
    const made = add.map(newJob)
    const now_ = new Map(join.map((t) => [t.id, t]))
    const was = libRef.current.todos.filter((t) => now_.has(t.id))
    await change((l) => ({ ...l, todos: [...l.todos.map((t) => { const n = now_.get(t.id); return n ? { ...n, notionId: t.notionId } : t }), ...made] }))
    return { made, undo: undoing(was, made.map((t) => t.id)) }
  }, [change, newJob, undoing])
  /** What has arrived goes where it was wanted. Under a lock, or two open tabs would each do it. */
  const act = useCallback((n: NewFiles) => oneTab(async () => {
    if (showingRef.current !== 'mine') return
    await catchUp()
    const l = libRef.current
    // Until the player has been read, everything would be new.
    if (!l.albums.some((a) => !a.gone)) return
    const acted = (await store.get<Acted>(ACTED)) ?? null
    const { rows } = weigh(n.arrivals, l, room(l, settingsRef.current.cardGb).free)
    const { join, add, seen } = takeUp(rows, (a) => stamps.current.get(a.id) ?? '', acted, (id) => edits.current.has(id))
    if (!join.length && !add.length && !seen.length && acted) return
    const { made, undo } = await putJobs(join.map((x) => x.job), add.map((x) => x.job))
    await store.set(ACTED, { ...acted, ...Object.fromEntries([...seen, ...join.map((x) => [x.key, x.job.id]), ...add.map((x, i) => [x.key, made[i].id])]) })
    const names = [...join.map((x) => x.job.title || x.job.artist), ...add.map((x) => x.job.title)]
    if (names.length) toast({ message: `${names.length < 4 ? list(names) : plural(names.length, 'album')} arrived. Ready for the skill.`, actionLabel: 'Undo', onAction: undo })
  }, 'arrivals'), [catchUp, putJobs, store, toast])
  // Only where the folder is watched. Elsewhere nobody can tell what is new from what has always been there.
  const watched = folder?.state === 'here'
  useEffect(() => {
    if (!ready || showing !== 'mine' || !watched || !newFiles || reading) return
    void act(newFiles)
  }, [ready, showing, watched, newFiles, reading, lib.albums, lib.todos, act])
  const putOn = useCallback((xs: Weighed[]) => {
    void putJobs(xs.flatMap((x) => (x.sought ? [joined(x.sought, x.a, x.c)] : [])), xs.flatMap((x) => (x.sought ? [] : [jobFor(x.a, x.c)]))).then(({ undo }) => {
      toast({ message: xs.length === 1 ? 'On your to-do list, ready for the skill' : `${xs.length} on your to-do list, ready for the skill`, actionLabel: 'Undo', onAction: undo })
    })
  }, [putJobs, toast])

  // The skill says it is done: the player is read, so that nobody has to ask for it. Once for each time it finishes.
  const checkedFor = useRef('')
  useEffect(() => {
    if (!ready || showing !== 'mine' || !settings.autoRead || there !== 'here' || reading || work) return
    const last = lib.todos.reduce((m, t) => (t.state === 'ready' && !t.dropped && t.said?.how === 'done' && t.said.at > m ? t.said.at : m), '')
    if (!last || last <= (lib.reading?.at ?? '') || checkedFor.current === last) return
    void (async () => {
      const h = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
      if (!h || !(await atHand(h)) || abort.current || working.current) return
      checkedFor.current = last
      await read(() => fromHandle(h), true)
    })()
  }, [ready, showing, settings.autoRead, there, reading, work, lib.todos, lib.reading, store, read])

  const checkNew = useCallback(async (files?: FileList) => {
    if (abort.current) return
    if (showingRef.current === 'demo') {
      const arrivals = edited(demoArrivals())
      setNewFiles({ arrivals, unreadable: [] })
      const { join } = takeUp(weigh(arrivals, libRef.current, Infinity).rows, (a) => a.id, null, () => false)
      if (join.length) { const { undo } = await putJobs(join.map((x) => x.job), []); toast({ message: `${list(join.map((x) => x.job.title))} arrived. Ready for the skill.`, actionLabel: 'Undo', onAction: undo }) }
      return
    }
    const stop = new AbortController()
    abort.current = stop
    try {
      // A folder that is watched is looked at by the watch, so that there is one account of what is in it.
      if (!files && canRemember() && settingsRef.current.watch) {
        const h = await store.get<FileSystemDirectoryHandle>(MUSIC).catch(() => undefined)
        if (!h || !(await allowed(h))) {
          const p = await pickFolder('music', alreadyFiled)
          if (!p) return
          await store.set(MUSIC, p.handle)
        }
        setReading({ done: 0, total: 0, name: '' })
        if ((await lookNow()) !== 'here') { toast({ message: 'The Music folder isn’t where it was. Choose it again.', tone: 'danger', actionLabel: 'Choose it', onAction: () => { void store.del(MUSIC).then(() => checkAgain.current()) } }); return }
      } else {
        const p = files ? fromList(files, alreadyFiled) : await remembered('music', alreadyFiled)
        if (!p) return
        setReading({ done: 0, total: 0, name: '' })
        if (p.handle) await store.set(MUSIC, p.handle).catch(() => {})
        const found = await readArrivals(p.files, { onProgress: setReading, signal: stop.signal })
        stamps.current = new Map()
        setNewFiles({ arrivals: edited(found.arrivals), unreadable: found.unreadable })
      }
      // The player too, if it is plugged in: what was put right since, by you or the skill, should not still be asked for.
      const h = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
      const at_ = h && !working.current ? await reopen(h) : null
      let player: NewFiles['player'] = h ? null : undefined
      if (at_ && !notThePlayer(at_)) {
        const before = libRef.current
        const at = before.reading?.at
        try {
          await readFrom(at_, stop.signal)
          if (libRef.current.reading?.at !== at) player = sortedOut(before, libRef.current)
        } catch (e) { if (stop.signal.aborted) throw e /* disconnected meanwhile: the music folder's part stands */ }
      }
      setNewFiles((n) => n && { ...n, player })
    } catch (e) {
      if (!stop.signal.aborted) toast({ message: `That folder couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [lookNow, putJobs, readFrom, remembered, store, toast])
  const checkAgain = useRef(checkNew)
  checkAgain.current = checkNew
  const editNew = useCallback((id: string, edit: Edit) => {
    edits.current.set(id, { ...edits.current.get(id), ...edit })
    setNewFiles((n) => n && { ...n, arrivals: n.arrivals.map((a) => (a.id === id ? { ...a, ...edit } : a)) })
  }, [])

  /* ── the published track lists ───────────────────────────────────────── */
  const askFor = useCallback(async (a: Album, how: Asking, where: Showing) => {
    const day = dayOf(nowRef.current())
    const published = where === 'demo' ? await new Promise<ReturnType<typeof demoPublished>>((r) => setTimeout(() => r(demoPublished(a, day)), given ? 0 : 90)) : await askPublished(a, day, { ...asking, ...how })
    how.signal?.throwIfAborted()
    await change((l) => mergePublished(l, a.id, published, nowRef.current()), where)
  }, [asking, change, given])
  const lookUp = useCallback(async (albums: Album[]) => {
    if (lookAbort.current) return
    const stop = new AbortController()
    lookAbort.current = stop
    const where = showingRef.current
    const alone = albums.length === 1
    let done = 0
    const asked = new Set<string>()
    const say = (name: string, busy = false) => setLooking({ done, total: albums.length, name, busy })
    try {
      // One that got no answer waits for a second round. Three in a row, and the catalogue is down rather than busy.
      let late: Album[] = []
      let inARow = 0
      let down: unknown = null
      const round = async (list: Album[], last: boolean) => {
        let next = 0
        const one = async () => {
          while (!down && next < list.length) {
            const a = list[next++]
            say(a.title)
            try { await askFor(a, { signal: stop.signal, deep: alone, onBusy: () => say(a.title, true) }, where) } catch (e) {
              if (!(e instanceof Busy) || last || alone || ++inARow === 3) { down ??= e; return }
              late.push(a)
              continue
            }
            inARow = 0
            done += 1
            asked.add(a.id)
            if (!stop.signal.aborted) say(a.title)
          }
        }
        await Promise.all(Array.from({ length: ASK_AT_ONCE }, one))
        if (down) throw down
      }
      await round(albums, false)
      if (late.length) { const again = late; late = []; await round(again, true) }
    } catch (e) { if (!stop.signal.aborted) toast({ message: message(e), tone: 'danger' }) } finally {
      lookAbort.current = null
      setLooking(null)
      if (done && where === showingRef.current) {
        const now_ = libRef.current.albums.filter((a) => asked.has(a.id))
        const [none, holes] = [now_.filter((a) => !a.published?.id).length, now_.filter((a) => a.published?.id && absent(a).length)]
        if (alone) toast(none ? 'No track list could be found for this album.' : holes.length ? 'Checked: something is missing.' : 'It’s all there. Nothing is missing.')
        else toast(`${plural(done, 'album')} checked. ${holes.length ? `${holes.length} ${holes.length === 1 ? 'has' : 'have'} tracks missing` : 'Nothing is missing'}${none ? `, and ${none} couldn’t be found` : ''}.`)
      }
    }
  }, [askFor, toast])
  const stopLooking = useCallback(() => lookAbort.current?.abort(), [])

  /* ── one finding, looked at again ────────────────────────────────────── */
  const recheck = useCallback(async (a: Album, trouble: Trouble): Promise<Outcome | null> => {
    if (abort.current || lookAbort.current) { toast('It’s still busy reading. Try again when that’s done.'); return null }
    const stop = new AbortController()
    abort.current = stop
    setRechecking(`${a.id} ${trouble}`)
    const where = showingRef.current
    const no = (said: string) => { toast({ message: said, tone: 'danger' }); return null }
    try {
      let found: Found
      const others: string[] = []
      if (where === 'demo') { await new Promise((r) => setTimeout(r, given ? 0 : 500)); found = demoFound() } else {
        const kept = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
        const root = kept ?? (await pickFolder('player'))?.handle
        if (!root) return null
        if (!(await allowed(root))) return no('The browser wasn’t allowed to read the player.')
        const alive = async () => { try { for await (const _ of (root as FileSystemDirectoryHandle & { values(): AsyncIterable<unknown> }).values()) return true } catch { /* gone */ } return false }
        if (!(await alive())) return no('The player isn’t plugged in. Connect it, then check again.')
        if (!kept) await store.set('handle:player', root).catch(() => {})
        const files = await folderOf(root, a.folder)
        if (!files) return no('Its folder is gone. Read the player to see what changed.')
        const all = (await store.get<HeardBefore>(HEARD)) ?? {}
        const mine = (p: string) => p.startsWith(`${a.folder}/`)
        const before = Object.fromEntries(Object.entries(all).filter(([p]) => mine(p)))
        found = await scanPlayer(files, before, { signal: stop.signal, alive }, false)
        found.albums = found.albums.filter((f) => f.folder === a.folder)
        if (!found.albums.length) return no(found.damaged?.length ? 'None of its files will open.' : 'Its folder is empty now. Read the player to see what changed.')
        await store.set(HEARD, { ...Object.fromEntries(Object.entries(all).filter(([p]) => !mine(p))), ...found.heard })
        open.current.set(a.folder, files)
        const pic = await found.covers.get(a.folder)?.().catch(() => null)
        if (pic) { try { await store.set(cover(a.id), await resizePhoto(new Blob([pic.bytes as BlobPart], { type: pic.type }), { maxEdge: 600 })); reveal(a.id) } catch { /* the drawn sleeve stays */ } }
        // Whether it is there twice is a question about the other folder.
        if (trouble === 'twice') for (const x of libRef.current.albums) if (x.id !== a.id && !x.gone && albumKey(x) === albumKey(a) && !(await folderOf(root, x.folder))?.length) others.push(x.id)
      }
      const f = found.albums.find((x) => x.folder === a.folder)
      if (!f) return no('It’s gone from the player. Read the player to see what changed.')
      const at = nowRef.current()
      await change((l) => {
        const next = mergeAlbum(l, a.id, f, at)
        if (!others.length) return next
        const day = dayOf(at)
        const albums = next.albums.map((x) => (others.includes(x.id) ? { ...x, gone: day, unsent: { ...x.unsent, facts: true as const } } : x))
        // Its other copy has left: let go, as a reading of the whole player does.
        return forgetLeft({ ...next, albums, todos: settle(next.todos, albums, day) })
      }, where)
      const still = () => { const now_ = libRef.current.albums.find((x) => x.id === a.id); return now_ && checklist(now_, twiceOver(libRef.current.albums).has(a.id)).find((c) => c.id === trouble && c.state !== 'ok') }
      let left = still()
      // Of a short track or a hole, the published list may know that it is as it should be.
      let asked = true
      const listed = !!left && (trouble === 'short' || trouble === 'missing')
      if (left && (trouble === 'short' || trouble === 'missing') && !libRef.current.albums.find((x) => x.id === a.id)?.published) {
        try { await askFor(libRef.current.albums.find((x) => x.id === a.id)!, { signal: stop.signal, deep: true }, where); left = still() } catch (e) { if (stop.signal.aborted) throw e; asked = false }
      }
      if (!left) { toast(`“${TROUBLE[trouble].filter}” is sorted for ${a.title}.${listed ? ' That’s how it was released.' : ''}`); return { solved: true, said: '' } }
      return { solved: false, said: `Just checked, and it’s still the same.${asked ? '' : ' The official track list couldn’t be looked up.'}` }
    } catch (e) {
      if (stop.signal.aborted) return null
      return no(e instanceof Unplugged ? 'The player came unplugged. Plug it back in, then check again.' : `It couldn’t be checked: ${message(e)}`)
    } finally { abort.current = null; setRechecking(null) }
  }, [askFor, change, given, store, toast])
  const clearNew = useCallback(() => { edits.current.clear(); setNewFiles(null); void store.replace([MUSIC, ACTED, 'music:standing'], []) }, [store])

  /* ── what you change ─────────────────────────────────────────────────── */
  const album = useCallback((id: string, fn: (a: Album) => Album) => void change((l) => ({ ...l, albums: l.albums.map((a) => (a.id === id ? fn(a) : a)) })), [change])
  const setNote = useCallback((id: string, note: string) => album(id, (a) => (a.note === note ? a : { ...a, note, unsent: { ...a.unsent, note: true } })), [album])
  const setFine = useCallback((id: string, t: Trouble, fine: boolean) => album(id, (a) => ({ ...a, fine: fine ? [...a.fine.filter((x) => x !== t), t] : a.fine.filter((x) => x !== t), unsent: { ...a.unsent, note: true } })), [album])
  const saveTodo = useCallback((t: Todo) => void change((l) => ({ ...l, todos: l.todos.some((x) => x.id === t.id) ? l.todos.map((x) => (x.id === t.id ? { ...t, notionId: x.notionId, unsent: true } : x)) : [...l.todos, { ...t, unsent: true }] })), [change])
  const addTodo = useCallback((t: NewTodo) => {
    const made = newJob(t)
    void change((l) => ({ ...l, todos: [...l.todos, made] }))
    return made
  }, [change, newJob])
  const addTodos = useCallback((ts: NewTodo[]) => {
    void putJobs([], ts).then(({ made, undo }) => toast({ message: made.length === 1 ? 'Added to your to-do list' : `${made.length} added to your to-do list`, actionLabel: 'Undo', onAction: undo }))
  }, [putJobs, toast])
  const dropTodo = useCallback((which: Todo | Todo[]) => {
    // Only marked: its row in Notion goes at the next sync, and Undo takes the mark off.
    const ts = new Map([which].flat().map((t) => [t.id, t]))
    void change((l) => ({ ...l, todos: l.todos.map((x) => (ts.has(x.id) ? { ...x, dropped: true } : x)) }))
    const back = (l: Library): Library => {
      const still = new Set(l.todos.map((x) => x.id))
      return { ...l, todos: [...l.todos.map((x): Todo => (ts.has(x.id) ? { ...x, dropped: undefined, unsent: true } : x)), ...[...ts.values()].filter((t) => !still.has(t.id)).map((t): Todo => ({ ...t, notionId: undefined, dropped: undefined, unsent: true }))] }
    }
    toast({ message: ts.size > 1 ? `${ts.size} cleared from your to-do list` : 'Off your to-do list. Nothing changed on the player', actionLabel: 'Undo', onAction: () => void change(back) })
  }, [change, toast])

  const coverOf = useCallback(async (a: Album): Promise<string | null> => {
    const had = urls.current.get(a.id)
    if (had) return had
    if (showingRef.current === 'demo' || !a.hasCover) return null
    let blob = await store.get<Blob>(cover(a.id)).catch(() => undefined)
    const there = a.notionId ? coverAt.current.get(a.notionId) : undefined
    if (!blob && there) {
      const res = await fetch(`/api/notion-photo-proxy?url=${encodeURIComponent(there)}`).catch(() => null)
      if (res?.ok) { blob = await res.blob(); await store.set(cover(a.id), blob).catch(() => {}) }
    }
    if (!blob) return null
    const url = URL.createObjectURL(blob)
    urls.current.set(a.id, url)
    return url
  }, [store])

  /** The same, where it is at hand already: a page can then be drawn with its cover from the first. */
  const coverNow = useCallback((id: string) => (showingRef.current === 'demo' ? null : urls.current.get(id) ?? null), [])
  // The colours of the covers on this device, in the pauses.
  const albumsRef = useRef(lib.albums)
  albumsRef.current = lib.albums
  useEffect(() => {
    if (!ready || reading) return undefined
    let here = true
    void lightUp(showing === 'mine' ? store : null, albumsRef.current, cover, () => here)
    return () => { here = false }
  }, [ready, showing, reading, lib.albums.length, store])

  const reload = useCallback(() => load(showingRef.current), [load])
  const erase = useCallback(async () => {
    // A reading that is still going on would put it all back.
    abort.current?.abort()
    lookAbort.current?.abort()
    const keys = await store.keys()
    await store.replace(showingRef.current === 'demo' ? [DEMO] : keys.filter((k) => k !== DEMO), [])
    open.current.clear()
    // What is on screen goes with it: the new music that was found, what was typed over it, the skill’s progress.
    edits.current.clear()
    setNewFiles(null)
    if (showingRef.current === 'mine') { known.current = null; working.current = null; setWork(null) }
    await load(showingRef.current)
  }, [store, load])

  // What is only waiting to be taken out of Notion is no longer on any screen.
  const shown = useMemo<Library>(() => ({ ...lib, albums: lib.albums.filter((a) => !a.dropped), todos: lib.todos.filter((t) => !t.dropped) }), [lib])
  const value: Notes = {
    lib: shown, ready, today, showing, show, settings, updateSettings, readPlayer, pickPlayer, there, askThere, sawAll, reading, stopReading, filesOf, newFiles, checkNew, clearNew, folder, askFolder, work, putOn, editNew, recheck, rechecking, lookUp, looking, stopLooking,
    setNote, setFine, saveTodo, addTodo, addTodos, dropTodo, coverOf, coverNow, sync, syncNow, unsent: linked && showing === 'mine' ? unsent : 0, online, toast, toasts, ask, question, store, reload, erase,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
