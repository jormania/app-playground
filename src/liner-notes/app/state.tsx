import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, type ToastInput } from '../../ds'
import { resizePhoto } from '../../shared/photo'
import { useBusy } from '../../shared/busy'
import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { useConfirm, type OpenQuestion, type Question } from '../../shared/useConfirm'
import { useOnline } from '../../shared/useOnline'
import { buildDemo, demoArrivals, demoFound, demoPublished } from '../data/demo'
import { EMPTY, type Album, type Library, type Reading, type Todo, type Trouble } from '../domain'
import { alreadyFiled, readArrivals, type Arrival } from '../lib/arrivals'
import { absent, checklist, twiceOver, TROUBLE } from '../lib/checks'
import { albumKey, dayOf, looksWrong, mergeAlbum, mergePublished, mergeReading, reunite, settle, sortedOut } from '../lib/merge'
import { useConnected } from './connected'
import { askPublished, Busy, type Asking } from '../lib/published'
import type { NewTodo } from '../lib/suggest'
import { plural } from '../lib/words'
import { scanPlayer, Unplugged, type Found, type HeardBefore, type Progress } from '../lib/scan'
import { allowed, atHand, canRemember, folderOf, fromHandle, fromList, notThePlayer, pickFolder, reopen, type Picked, type SourceFile, type There } from '../lib/source'
import { CHANNEL, DB, LIBRARY } from '../store/backup'
import { absorb, countUnsent, discard, elsewhere, linkTo, markAlbum, markTodo, pull, push, readSaid, sayRead, setUp, tell, type Ids, type Link, type Refused } from '../store/notion'
import { connected, loadSettings, saveSettings, SHOWING_KEY, type Settings } from '../store/settings'

export type Showing = 'demo' | 'mine'
const DEMO = 'demo-library'
/** The Notion page this library was last sent to. */
const SENT_TO = 'sent-to'
const HEARD = 'heard'
/** Set once every file has been read, the ones Chrome hides included. */
const SAW_ALL = 'saw-all'
/** A reading this fresh isn't made again by itself. */
const FRESH = 30 * 60_000
/** Albums compared at a time: well inside the fifty questions in five seconds that Deezer allows. */
const ASK_AT_ONCE = 3
/** What `reading.name` says while the pictures are taken in, after the last file. */
export const COVERS = 'covers'
const cover = (id: string) => `cover:${id}`
const keyOf = (s: Showing) => (s === 'demo' ? DEMO : LIBRARY)

export type SyncState = { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number }
/** `player`: what a reading of the player on the way found settled, or null when it couldn't be read just then. */
/** What you wrote over a release's names before it went on the list. */
export type Edit = Partial<Pick<Arrival, 'artist' | 'title' | 'year' | 'category'>>
/** What came of looking at one finding again. */
export type Outcome = { solved: boolean; said: string }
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
  /** Forget an album that has left the player, here and in Notion. */
  forget: (a: Album) => void
  saveTodo: (t: Todo) => void
  addTodo: (t: Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>) => Todo
  dropTodo: (t: Todo | Todo[]) => void
  /** Several at once, with one Undo. */
  addTodos: (ts: NewTodo[]) => void
  coverOf: (a: Album) => Promise<string | null>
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
/** Two tabs with the app open would both send what is new, and Notion would have it twice. The second waits, and finds it sent. */
async function oneTab(fn: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request('liner-notes:sync', fn)
  else await fn()
}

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
      if (n === made.current) { libRef.current = l; setLib(l) }
    }
  }, [store])
  const change = useCallback(async (fn: (l: Library) => Library, where = showingRef.current) => {
    if (where === showingRef.current) { made.current += 1; libRef.current = fn(libRef.current); setLib(libRef.current) }
    try {
      await store.update<Library>(keyOf(where), (l) => fn(l ?? EMPTY))
      channel.current?.postMessage('changed')
    } catch (e) { toast({ message: `That couldn’t be kept on this device: ${message(e)}`, tone: 'danger' }) }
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
  const show = useCallback((s: Showing) => { writeJson(SHOWING_KEY, s); setNewFiles(null); edits.current.clear(); lookAbort.current?.abort(); open.current.clear(); void load(s) }, [load])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => { const next = { ...s, ...patch }; saveSettings(next); return next })
  }, [])

  /* ── Notion ──────────────────────────────────────────────────────────── */
  const linked = connected(settings) || !!givenLink
  const link = useMemo(() => givenLink ?? linkTo(settings.notionToken, settings.notionPage), [givenLink, settings.notionToken, settings.notionPage])
  const syncing = useRef(false)
  const again = useRef(false)
  const known = useRef<{ link: Link; ids: Ids; said: string } | null>(null)
  const coverAt = useRef(new Map<string, string>())
  const syncNow = useCallback(async () => {
    if (!linked || showingRef.current !== 'mine') return
    if (syncing.current) { again.current = true; return }
    syncing.current = true
    const mine = (fn: (l: Library) => Library) => change(fn, 'mine')
    try { await oneTab(async () => {
      do {
        again.current = false
        await catchUp()
        setSync((s) => ({ state: 'busy', refused: s.refused }))
        if (known.current?.link !== link) known.current = { link, ...(await setUp(link)) }
        const { ids } = known.current
        const was = await store.get<string>(SENT_TO)
        if (was && was !== link.page) await mine(elsewhere)
        if (was !== link.page) await store.set(SENT_TO, link.page)
        const got = await pull(link, ids, undefined, libRef.current)
        await discard(link, got.twins)
        const said = readSaid(known.current.said)
        // Two devices can each have seen one half of an album that moved.
        await mine((l) => ({ ...reunite(absorb(l, got)), ...(said && (!l.reading || said.at > l.reading.at) ? { elsewhere: said } : {}) }))
        for (const { album, coverUrl } of got.albums) if (coverUrl) coverAt.current.set(album.notionId!, coverUrl)
        // Another library may have been opened meanwhile: what is sent is read from where it is kept.
        const kept = async () => (showingRef.current === 'mine' ? libRef.current : (await store.get<Library>(LIBRARY)) ?? EMPTY)
        let now_ = await kept()
        const refused = await push(link, ids, {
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
      setSync((s) => ({ state: 'failed', error: message(e), refused: s.refused }))
    } finally { syncing.current = false }
  }, [linked, link, change, store, catchUp])

  const unsent = useMemo(() => countUnsent(lib), [lib])
  useEffect(() => { if (!linked) setSync({ state: 'off', refused: [] }) }, [linked])
  useEffect(() => { if (ready && linked && online && showing === 'mine') void syncNow() }, [ready, linked, online, showing, syncNow])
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
    if (wrong && quiet) { toast(`${r.gone.length} albums aren’t on the card that is connected, so nothing was changed. Read the player to look at it.`); return false }
    if (wrong && !(await ask({
      title: `${r.gone.length} albums aren’t there`, message: 'Is this the right card, and is it all there? If so, they are marked as having left the player. If not, nothing is changed.', yes: 'They’re gone', no: 'Leave it as it was',
    }))) return false
    // Pictures first: the rows go to Notion as soon as the library changes.
    if (where === 'mine') await keepCovers(found, library, r)
    await change((l) => mergeReading(l, found, new Date(r.at)).library, where)
    const n = found.albums.length
    const news = r.added.length + r.changed.length + r.gone.length
    if (news || !quiet) toast(news ? `${plural(n, 'album')} read. ${[r.added.length && `${r.added.length} new`, r.changed.length && `${r.changed.length} changed`, r.gone.length && `${r.gone.length} gone`].filter(Boolean).join(', ')}.` : `${plural(n, 'album')} read. Nothing has changed.`)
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
      if (stop.signal.aborted) { if (where === 'mine') toast('Stopped, and nothing was changed. The next reading goes on from here.') }
      else if (e instanceof Unplugged) toast({ message: `The player was disconnected, so nothing was changed. ${e.done.toLocaleString('en-GB')} of ${plural(e.total, 'file')} were read and are kept: connect it and read again to go on.`, tone: 'danger' })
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
      toast({ message: 'The player isn’t connected. Connect it and try again. If it is, it may have another drive letter now.', tone: 'danger', actionLabel: 'Choose the drive', onAction: () => void pickPlayer() })
      return
    }
    await read(async () => (files ? fromList(files) : canRemember() ? remembered('player') : null))
  }, [askThere, pickPlayer, read, remembered, toast])
  // The player is there and the browser needn't ask: read it without being told to, once a visit.
  const readItself = useRef(false)
  useEffect(() => {
    if (!ready || showing !== 'mine' || !settings.autoRead || !canRemember()) return undefined
    let here = true
    const look = async () => {
      if (readItself.current || abort.current || document.visibilityState !== 'visible') return
      const last = libRef.current.reading?.at
      if (!last || nowRef.current().getTime() - Date.parse(last) < FRESH) return
      const h = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
      if (!h || !(await atHand(h)) || !here || readItself.current || showingRef.current !== 'mine') return
      readItself.current = true
      await read(() => fromHandle(h), true)
    }
    void look()
    const again = () => void look()
    document.addEventListener('visibilitychange', again)
    return () => { here = false; document.removeEventListener('visibilitychange', again) }
    // `there`: also when it is connected later on.
  }, [ready, showing, settings.autoRead, store, read, there])
  const stopReading = useCallback(() => abort.current?.abort(), [])
  const filesOf = useCallback((a: Album) => open.current.get(a.folder) ?? [], [])

  const checkNew = useCallback(async (files?: FileList) => {
    if (abort.current) return
    // What you wrote over a name is still meant when the folder is looked at again.
    const edited = (xs: Arrival[]) => xs.map((x) => ({ ...x, ...edits.current.get(x.id) }))
    if (showingRef.current === 'demo') { setNewFiles({ arrivals: edited(demoArrivals()), unreadable: [] }); return }
    const stop = new AbortController()
    abort.current = stop
    try {
      const p = files ? fromList(files, alreadyFiled) : await remembered('music', alreadyFiled)
      if (!p) return
      setReading({ done: 0, total: 0, name: '' })
      if (p.handle) await store.set('handle:music', p.handle).catch(() => {})
      const found = await readArrivals(p.files, { onProgress: setReading, signal: stop.signal })
      // The player too, if it is plugged in: what was put right since, by you or the skill, should not still be asked for.
      const h = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
      const there = h ? await reopen(h) : null
      let player: NewFiles['player'] = h ? null : undefined
      if (there && !notThePlayer(there)) {
        const before = libRef.current
        const at = before.reading?.at
        try {
          await readFrom(there, stop.signal)
          if (libRef.current.reading?.at !== at) player = sortedOut(before, libRef.current)
        } catch (e) { if (stop.signal.aborted) throw e /* disconnected meanwhile: the music folder's part stands */ }
      }
      setNewFiles({ ...found, arrivals: edited(found.arrivals), player })
    } catch (e) {
      if (!stop.signal.aborted) toast({ message: `That folder couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [readFrom, remembered, store, toast])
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
        if (alone) toast(none ? 'No published list fits this album.' : holes.length ? 'Compared. Something is missing.' : 'Compared. Every published track is there.')
        else toast(`${plural(done, 'album')} compared. ${holes.length ? `${holes.length} ${holes.length === 1 ? 'has' : 'have'} tracks missing` : 'No track is missing'}${none ? `, and for ${none} no list was found` : ''}.`)
      }
    }
  }, [askFor, toast])
  const stopLooking = useCallback(() => lookAbort.current?.abort(), [])

  /* ── one finding, looked at again ────────────────────────────────────── */
  const recheck = useCallback(async (a: Album, trouble: Trouble): Promise<Outcome | null> => {
    if (abort.current || lookAbort.current) { toast('Something is being read already. Try again when it has finished.'); return null }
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
        if (!(await alive())) return no('The player isn’t connected. Connect it, then check again.')
        if (!kept) await store.set('handle:player', root).catch(() => {})
        const files = await folderOf(root, a.folder)
        if (!files) return no('Its folder isn’t there any more. Read the player to see what has changed.')
        const all = (await store.get<HeardBefore>(HEARD)) ?? {}
        const mine = (p: string) => p.startsWith(`${a.folder}/`)
        const before = Object.fromEntries(Object.entries(all).filter(([p]) => mine(p)))
        found = await scanPlayer(files, before, { signal: stop.signal, alive }, false)
        found.albums = found.albums.filter((f) => f.folder === a.folder)
        if (!found.albums.length) return no(found.damaged?.length ? 'None of its files can be read.' : 'There is no music in its folder any more. Read the player to see what has changed.')
        await store.set(HEARD, { ...Object.fromEntries(Object.entries(all).filter(([p]) => !mine(p))), ...found.heard })
        open.current.set(a.folder, files)
        const pic = await found.covers.get(a.folder)?.().catch(() => null)
        if (pic) { try { await store.set(cover(a.id), await resizePhoto(new Blob([pic.bytes as BlobPart], { type: pic.type }), { maxEdge: 600 })); reveal(a.id) } catch { /* the drawn sleeve stays */ } }
        // Whether it is there twice is a question about the other folder.
        if (trouble === 'twice') for (const x of libRef.current.albums) if (x.id !== a.id && !x.gone && albumKey(x) === albumKey(a) && !(await folderOf(root, x.folder))?.length) others.push(x.id)
      }
      const f = found.albums.find((x) => x.folder === a.folder)
      if (!f) return no('It isn’t there any more. Read the player to see what has changed.')
      const at = nowRef.current()
      await change((l) => {
        const next = mergeAlbum(l, a.id, f, at)
        if (!others.length) return next
        const day = dayOf(at)
        const albums = next.albums.map((x) => (others.includes(x.id) ? { ...x, gone: day, unsent: { ...x.unsent, facts: true as const } } : x))
        return { ...next, albums, todos: settle(next.todos, albums, day) }
      }, where)
      const still = () => { const now_ = libRef.current.albums.find((x) => x.id === a.id); return now_ && checklist(now_, twiceOver(libRef.current.albums).has(a.id)).find((c) => c.id === trouble && c.state !== 'ok') }
      let left = still()
      // Of a short track or a hole, the published list may know that it is as it should be.
      let asked = true
      const listed = !!left && (trouble === 'short' || trouble === 'missing')
      if (left && (trouble === 'short' || trouble === 'missing') && !libRef.current.albums.find((x) => x.id === a.id)?.published) {
        try { await askFor(libRef.current.albums.find((x) => x.id === a.id)!, { signal: stop.signal, deep: true }, where); left = still() } catch (e) { if (stop.signal.aborted) throw e; asked = false }
      }
      if (!left) { toast(`“${TROUBLE[trouble].filter}” is solved for ${a.title}.${listed ? ' The published track list says it should be like this.' : ''}`); return { solved: true, said: '' } }
      return { solved: false, said: `Checked just now: still so.${asked ? '' : ' The published track list couldn’t be asked for.'}` }
    } catch (e) {
      if (stop.signal.aborted) return null
      return no(e instanceof Unplugged ? 'The player was disconnected. Connect it, then check again.' : `It couldn’t be checked: ${message(e)}`)
    } finally { abort.current = null; setRechecking(null) }
  }, [askFor, change, given, store, toast])
  const clearNew = useCallback(() => { edits.current.clear(); setNewFiles(null); void store.del('handle:music') }, [store])

  /* ── what you change ─────────────────────────────────────────────────── */
  const album = useCallback((id: string, fn: (a: Album) => Album) => void change((l) => ({ ...l, albums: l.albums.map((a) => (a.id === id ? fn(a) : a)) })), [change])
  const setNote = useCallback((id: string, note: string) => album(id, (a) => (a.note === note ? a : { ...a, note, unsent: { ...a.unsent, note: true } })), [album])
  const setFine = useCallback((id: string, t: Trouble, fine: boolean) => album(id, (a) => ({ ...a, fine: fine ? [...a.fine.filter((x) => x !== t), t] : a.fine.filter((x) => x !== t), unsent: { ...a.unsent, note: true } })), [album])
  const forget = useCallback((a: Album) => {
    void change((l) => ({ ...l, albums: l.albums.map((x) => (x.id === a.id ? { ...x, dropped: true } : x)) }))
    toast({ message: `${a.title} deleted from the app’s records`, actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, albums: [...l.albums.filter((x) => x.id !== a.id), { ...a, notionId: undefined, unsent: { facts: true, note: true, ...(a.hasCover ? { cover: true as const } : {}) } }] })) })
  }, [change, toast])
  const saveTodo = useCallback((t: Todo) => void change((l) => ({ ...l, todos: l.todos.some((x) => x.id === t.id) ? l.todos.map((x) => (x.id === t.id ? { ...t, notionId: x.notionId, unsent: true } : x)) : [...l.todos, { ...t, unsent: true }] })), [change])
  const addTodo = useCallback((t: Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>) => {
    const made: Todo = { ...t, id: `t${crypto.randomUUID().slice(0, 13)}`, added: dayOf(nowRef.current()), doneOn: null, result: '', unsent: true }
    void change((l) => ({ ...l, todos: [...l.todos, made] }))
    return made
  }, [change])
  const addTodos = useCallback((ts: NewTodo[]) => {
    const made = ts.map((t): Todo => ({ ...t, id: `t${crypto.randomUUID().slice(0, 13)}`, added: dayOf(nowRef.current()), doneOn: null, result: '', unsent: true }))
    const ids = new Set(made.map((t) => t.id))
    void change((l) => ({ ...l, todos: [...l.todos, ...made] }))
    toast({ message: made.length === 1 ? 'Added to your to-do list' : `${made.length} added to your to-do list`, actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, todos: l.todos.flatMap((t) => (!ids.has(t.id) ? [t] : t.notionId ? [{ ...t, dropped: true as const }] : [])) })) })
  }, [change, toast])
  const dropTodo = useCallback((which: Todo | Todo[]) => {
    // Only marked: its row in Notion goes at the next sync, and Undo takes the mark off.
    const ts = new Map([which].flat().map((t) => [t.id, t]))
    void change((l) => ({ ...l, todos: l.todos.map((x) => (ts.has(x.id) ? { ...x, dropped: true } : x)) }))
    const back = (l: Library): Library => {
      const still = new Set(l.todos.map((x) => x.id))
      return { ...l, todos: [...l.todos.map((x): Todo => (ts.has(x.id) ? { ...x, dropped: undefined, unsent: true } : x)), ...[...ts.values()].filter((t) => !still.has(t.id)).map((t): Todo => ({ ...t, notionId: undefined, dropped: undefined, unsent: true }))] }
    }
    toast({ message: ts.size > 1 ? `${ts.size} cleared from your to-do list` : 'Deleted from your to-do list. The player isn’t touched', actionLabel: 'Undo', onAction: () => void change(back) })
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

  const reload = useCallback(() => load(showingRef.current), [load])
  const erase = useCallback(async () => {
    const keys = await store.keys()
    await store.replace(showingRef.current === 'demo' ? [DEMO] : keys.filter((k) => k !== DEMO), [])
    open.current.clear()
    if (showingRef.current === 'mine') known.current = null
    await load(showingRef.current)
  }, [store, load])

  // What is only waiting to be taken out of Notion is no longer on any screen.
  const shown = useMemo<Library>(() => ({ ...lib, albums: lib.albums.filter((a) => !a.dropped), todos: lib.todos.filter((t) => !t.dropped) }), [lib])
  const value: Notes = {
    lib: shown, ready, today, showing, show, settings, updateSettings, readPlayer, pickPlayer, there, askThere, sawAll, reading, stopReading, filesOf, newFiles, checkNew, clearNew, editNew, recheck, rechecking, lookUp, looking, stopLooking,
    setNote, setFine, forget, saveTodo, addTodo, addTodos, dropTodo, coverOf, sync, syncNow, unsent: linked && showing === 'mine' ? unsent : 0, online, toast, toasts, ask, question, store, reload, erase,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
