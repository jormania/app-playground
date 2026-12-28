import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, type ToastInput } from '../../ds'
import { resizePhoto } from '../../shared/photo'
import { useBusy } from '../../shared/busy'
import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { readJson, writeJson } from '../../shared/storage'
import { useConfirm, type OpenQuestion, type Question } from '../../shared/useConfirm'
import { useOnline } from '../../shared/useOnline'
import { buildDemo, demoArrivals, demoFound } from '../data/demo'
import { EMPTY, type Album, type Library, type Reading, type Todo, type Trouble } from '../domain'
import { alreadyFiled, readArrivals, type Arrival } from '../lib/arrivals'
import { dayOf, looksWrong, mergeReading, sortedOut } from '../lib/merge'
import { plural } from '../lib/words'
import { scanPlayer, type Found, type HeardBefore, type Progress } from '../lib/scan'
import { canRemember, fromList, notThePlayer, pickFolder, reopen, type Picked, type SourceFile } from '../lib/source'
import { CHANNEL, DB, LIBRARY } from '../store/backup'
import { elsewhere, absorb, countUnsent, linkTo, markAlbum, markTodo, pull, push, readSaid, sayRead, setUp, tell, type Ids, type Link, type Refused } from '../store/notion'
import { connected, loadSettings, saveSettings, SHOWING_KEY, type Settings } from '../store/settings'

export type Showing = 'demo' | 'mine'
const DEMO = 'demo-library'
/** The Notion page this library was last sent to. */
const SENT_TO = 'sent-to'
const HEARD = 'heard'
/** Set once every file has been read, the ones Chrome hides included. */
const SAW_ALL = 'saw-all'
/** What `reading.name` says while the pictures are taken in, after the last file. */
export const COVERS = 'covers'
const cover = (id: string) => `cover:${id}`
const keyOf = (s: Showing) => (s === 'demo' ? DEMO : LIBRARY)

export type SyncState = { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number }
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
  /** Has every file been read once, so that none can be hidden without our knowing? */
  sawAll: boolean
  reading: Progress | null
  stopReading: () => void
  /** The files of an album, while the player that was read is still open in this visit. */
  filesOf: (a: Album) => SourceFile[]
  newFiles: NewFiles | null
  checkNew: (files?: FileList) => Promise<void>
  clearNew: () => void
  setNote: (id: string, note: string) => void
  setFine: (id: string, trouble: Trouble, fine: boolean) => void
  /** Forget an album that has left the player, here and in Notion. */
  forget: (a: Album) => void
  saveTodo: (t: Todo) => void
  addTodo: (t: Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>) => Todo
  dropTodo: (t: Todo) => void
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

export interface ProviderProps { children: ReactNode; store?: KeyValueStore; now?: () => Date; link?: Link }

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')
const SYNC_AFTER = 1500

export function NotesProvider({ children, store: given, now = () => new Date(), link: givenLink }: ProviderProps) {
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
  const open = useRef(new Map<string, SourceFile[]>())
  const urls = useRef(new Map<string, string>())
  useBusy(!!reading)

  /* ── the library ─────────────────────────────────────────────────────── */
  const channel = useRef<BroadcastChannel | null>(null)
  const change = useCallback(async (fn: (l: Library) => Library, where = showingRef.current) => {
    if (where === showingRef.current) { libRef.current = fn(libRef.current); setLib(libRef.current) }
    await store.update<Library>(keyOf(where), (l) => fn(l ?? EMPTY))
    channel.current?.postMessage('changed')
  }, [store])

  const load = useCallback(async (s: Showing) => {
    let l = await store.get<Library>(keyOf(s))
    if (!l && s === 'demo') { l = buildDemo(nowRef.current()); await store.set(DEMO, l) }
    showingRef.current = s
    libRef.current = l ?? EMPTY
    setLib(libRef.current)
    setShowing(s)
    setSawAll(s === 'demo' || !canRemember() || !!(await store.get<boolean>(SAW_ALL)))
    setReady(true)
  }, [store])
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
  const show = useCallback((s: Showing) => { writeJson(SHOWING_KEY, s); setNewFiles(null); open.current.clear(); void load(s) }, [load])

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
    try {
      do {
        again.current = false
        setSync((s) => ({ state: 'busy', refused: s.refused }))
        if (known.current?.link !== link) known.current = { link, ...(await setUp(link)) }
        const { ids } = known.current
        const was = await store.get<string>(SENT_TO)
        if (was && was !== link.page) await mine(elsewhere)
        if (was !== link.page) await store.set(SENT_TO, link.page)
        const got = await pull(link, ids)
        const said = readSaid(known.current.said)
        await mine((l) => ({ ...absorb(l, got), ...(said && (!l.reading || said.at > l.reading.at) ? { elsewhere: said } : {}) }))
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
    } catch (e) {
      known.current = null
      setSync((s) => ({ state: 'failed', error: message(e), refused: s.refused }))
    } finally { syncing.current = false }
  }, [linked, link, change, store])

  const unsent = useMemo(() => countUnsent(lib), [lib])
  useEffect(() => { if (!linked) setSync({ state: 'off', refused: [] }) }, [linked])
  useEffect(() => { if (ready && linked && online && showing === 'mine') void syncNow() }, [ready, linked, online, showing, syncNow])
  const stuck = sync.refused.length
  useEffect(() => {
    // What Notion refused is not sent again by itself.
    if (!ready || !linked || !online || showing !== 'mine' || unsent <= stuck) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AFTER)
    return () => clearTimeout(t)
  }, [ready, linked, online, showing, unsent, stuck, lib, syncNow])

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

  const takeIn = useCallback(async (found: Found, where: Showing) => {
    const known_ = libRef.current
    const { reading: r, library } = mergeReading(known_, found, nowRef.current())
    if (looksWrong(r, known_.albums.filter((a) => !a.gone).length) && !(await ask({
      title: `${r.gone.length} albums aren’t there`, message: 'Is this the right card, and is it all there? If so, they are marked as having left the player. If not, nothing is changed.', yes: 'They’re gone', no: 'Leave it as it was',
    }))) return
    // Pictures first: the rows go to Notion as soon as the library changes.
    if (where === 'mine') await keepCovers(found, library, r)
    await change((l) => mergeReading(l, found, new Date(r.at)).library, where)
    const n = found.albums.length
    const news = r.added.length + r.changed.length + r.gone.length
    toast(news ? `${plural(n, 'album')} read. ${[r.added.length && `${r.added.length} new`, r.changed.length && `${r.changed.length} changed`, r.gone.length && `${r.gone.length} gone`].filter(Boolean).join(', ')}.` : `${plural(n, 'album')} read. Nothing has changed.`)
  }, [ask, change, keepCovers, toast])

  const readFrom = useCallback(async (p: Picked, signal: AbortSignal) => {
    if (p.handle) await store.set('handle:player', p.handle).catch(() => {})
    const found = await scanPlayer(p.files, (await store.get<HeardBefore>(HEARD)) ?? {}, setReading, signal, !p.handle)
    open.current = new Map(found.albums.map((a) => [a.folder, p.files.filter((f) => f.path.startsWith(`${a.folder}/`))]))
    if (showingRef.current !== 'mine') return
    await takeIn(found, 'mine')
    await store.set(HEARD, found.heard)
    if (!p.handle) { await store.set(SAW_ALL, true); setSawAll(true) }
  }, [store, takeIn])

  const read = useCallback(async (get: () => Promise<Picked | null>) => {
    if (abort.current) return
    const stop = new AbortController()
    abort.current = stop
    const where = showingRef.current
    try {
      setReading({ done: 0, total: 0, name: '' })
      if (where === 'demo') {
        const found = demoFound()
        for (let i = 0; i <= 20; i++) { stop.signal.throwIfAborted(); setReading({ done: i * 19, total: 380, name: found.albums[Math.min(i, 19)].folder }); await new Promise((r) => setTimeout(r, given ? 0 : 60)) }
        return await takeIn(found, where)
      }
      const p = await get()
      if (!p) return
      const no = notThePlayer(p)
      if (no) { toast({ message: no, tone: 'danger' }); return }
      await readFrom(p, stop.signal)
    } catch (e) {
      if (!stop.signal.aborted) toast({ message: `The player couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [given, readFrom, takeIn, toast])

  const remembered = useCallback(async (which: 'player' | 'music', skip?: (n: string) => boolean): Promise<Picked | null> => {
    const h = await store.get<FileSystemDirectoryHandle>(`handle:${which}`).catch(() => undefined)
    return (h && (await reopen(h, skip))) || pickFolder(which, skip)
  }, [store])
  const readPlayer = useCallback((files?: FileList) => read(async () => (files ? fromList(files) : canRemember() ? remembered('player') : null)), [read, remembered])
  const pickPlayer = useCallback(() => read(() => pickFolder('player')), [read])
  const stopReading = useCallback(() => abort.current?.abort(), [])
  const filesOf = useCallback((a: Album) => open.current.get(a.folder) ?? [], [])

  const checkNew = useCallback(async (files?: FileList) => {
    if (abort.current) return
    if (showingRef.current === 'demo') { setNewFiles({ arrivals: demoArrivals(), unreadable: [] }); return }
    const stop = new AbortController()
    abort.current = stop
    try {
      const p = files ? fromList(files, alreadyFiled) : await remembered('music', alreadyFiled)
      if (!p) return
      setReading({ done: 0, total: 0, name: '' })
      if (p.handle) await store.set('handle:music', p.handle).catch(() => {})
      const found = await readArrivals(p.files, setReading, stop.signal)
      // The player too, if it is plugged in: what was put right since, by you or the skill, should not still be asked for.
      const h = await store.get<FileSystemDirectoryHandle>('handle:player').catch(() => undefined)
      const there = h ? await reopen(h) : null
      let player: NewFiles['player'] = h ? null : undefined
      if (there && !notThePlayer(there)) {
        const before = libRef.current
        const at = before.reading?.at
        await readFrom(there, stop.signal)
        if (libRef.current.reading?.at !== at) player = sortedOut(before, libRef.current)
      }
      setNewFiles({ ...found, player })
    } catch (e) {
      if (!stop.signal.aborted) toast({ message: `That folder couldn’t be read: ${message(e)}`, tone: 'danger' })
    } finally { abort.current = null; setReading(null) }
  }, [readFrom, remembered, store, toast])
  const clearNew = useCallback(() => { setNewFiles(null); void store.del('handle:music') }, [store])

  /* ── what you change ─────────────────────────────────────────────────── */
  const album = useCallback((id: string, fn: (a: Album) => Album) => void change((l) => ({ ...l, albums: l.albums.map((a) => (a.id === id ? fn(a) : a)) })), [change])
  const setNote = useCallback((id: string, note: string) => album(id, (a) => (a.note === note ? a : { ...a, note, unsent: { ...a.unsent, note: true } })), [album])
  const setFine = useCallback((id: string, t: Trouble, fine: boolean) => album(id, (a) => ({ ...a, fine: fine ? [...a.fine.filter((x) => x !== t), t] : a.fine.filter((x) => x !== t), unsent: { ...a.unsent, note: true } })), [album])
  const forget = useCallback((a: Album) => {
    void change((l) => ({ ...l, albums: l.albums.map((x) => (x.id === a.id ? { ...x, dropped: true } : x)) }))
    toast({ message: `${a.title} forgotten`, actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, albums: [...l.albums.filter((x) => x.id !== a.id), { ...a, notionId: undefined, unsent: { facts: true, note: true, ...(a.hasCover ? { cover: true as const } : {}) } }] })) })
  }, [change, toast])
  const saveTodo = useCallback((t: Todo) => void change((l) => ({ ...l, todos: l.todos.some((x) => x.id === t.id) ? l.todos.map((x) => (x.id === t.id ? { ...t, notionId: x.notionId, unsent: true } : x)) : [...l.todos, { ...t, unsent: true }] })), [change])
  const addTodo = useCallback((t: Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>) => {
    const made: Todo = { ...t, id: `t${crypto.randomUUID().slice(0, 13)}`, added: dayOf(nowRef.current()), doneOn: null, result: '', unsent: true }
    void change((l) => ({ ...l, todos: [...l.todos, made] }))
    return made
  }, [change])
  const dropTodo = useCallback((t: Todo) => {
    // Only marked: its row in Notion goes at the next sync, and Undo takes the mark off.
    void change((l) => ({ ...l, todos: l.todos.map((x) => (x.id === t.id ? { ...x, dropped: true } : x)) }))
    toast({ message: 'Removed from the list', actionLabel: 'Undo', onAction: () => void change((l) => ({ ...l, todos: l.todos.some((x) => x.id === t.id) ? l.todos.map((x) => (x.id === t.id ? { ...x, dropped: undefined, unsent: true } : x)) : [...l.todos, { ...t, notionId: undefined, dropped: undefined, unsent: true }] })) })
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
    lib: shown, ready, today, showing, show, settings, updateSettings, readPlayer, pickPlayer, sawAll, reading, stopReading, filesOf, newFiles, checkNew, clearNew,
    setNote, setFine, forget, saveTodo, addTodo, dropTodo, coverOf, sync, syncNow, unsent: linked && showing === 'mine' ? unsent : 0, online, toast, toasts, ask, question, store, reload, erase,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
