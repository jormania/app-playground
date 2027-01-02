import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, type ToastInput } from '../../ds'
import { useBusy } from '../../shared/busy'
import { indexedDbStore, type KeyValueStore } from '../../shared/kvStore'
import { hash } from '../../shared/notionFiles'
import { oneTab as oneTabOf, tookOver } from '../../shared/oneTab'
import { readJson, writeJson } from '../../shared/storage'
import { useComeBack } from '../../shared/useComeBack'
import { useConfirm, type OpenQuestion, type Question } from '../../shared/useConfirm'
import { useOnline } from '../../shared/useOnline'
import { list, plural } from '../../shared/words'
import { buildDemo } from '../data/demo'
import { clean, EMPTY, type Kind, type Library, type Mark, type Mine, type Title, type Viewing } from '../domain'
import { dayKey } from '../lib/days'
import { askCredits, type AskCredits } from '../lib/credits'
import { askAll, askCatalogue, ASKS, learn, toAsk, type AskCatalogue } from '../lib/details'
import { settle } from '../lib/infer'
import { takeExport, takeStremio, type Brought } from '../lib/merge'
import { epKey, epOf, nameKey } from '../lib/names'
import { askStremio, readStremio, signIn, type Ask } from '../lib/stremio'
import { readExport } from '../lib/trakt'
import { diaryOf, itemsOf, runOf, type Item, type Seen } from '../lib/view'
import { CHANNEL, DB, LIBRARY } from '../store/backup'
import { askPoster, posterUrl, uncovered, absorb, countUnsent, discard, elsewhere, importSaid, linkTo, markTitle, markViewing, pull, push, sayImport, setUp, tell, WHICH, type Ids, type Link, type Refused } from '../store/notion'
import { connected, loadKey, loadSettings, saveKey, saveSettings, SHOWING_KEY, type Settings } from '../store/settings'
import { lightUp } from './lights'

export type Showing = 'demo' | 'mine'
/** The Notion page, and the databases on it, that this diary was last sent to. */
const [SENT_TO, SENT_TABLES] = ['sent-to', 'sent-tables']
/** What this device has asked the catalogue for (`ASKS`). */
const ASKED_FOR = 'asked-for'
/** What is still to be said under the diary's name in Notion. */
const TO_SAY = 'to-say'
/** When this device last asked Stremio. */
const ASKED = 'stremio-asked'
/** What was asked so short a while ago is not asked again by itself. */
const STILL_FRESH = 5 * 60_000

export type SyncState = { state: 'off' | 'idle' | 'busy' | 'failed'; error?: string; refused: Refused[]; done?: number; total?: number; /** Rows in Notion tied to no title. */ adrift?: number }
/** An export on its way: read, brought in, then written to Notion. `done` is only said once Notion has every row. */
export interface Bringing { step: 'reading' | 'asking' | 'looking' | 'writing' | 'done' | 'waiting' | 'failed'; brought?: Brought; error?: string; /** Looked up so far, of how many. */ done?: number; total?: number }
export interface Visit { title: string; kind: Kind; year?: number; day: string; where?: string; season?: number; episode?: number; /** The title it is, where it is known already. */ id?: string }
export interface StremioState { on: boolean; busy: boolean; error?: string; /** When this device last heard from it. */ at?: string }

interface Diary {
  lib: Library
  /** Every title, without those you dropped if you hide them. */
  items: Item[]
  /** How many you dropped, hidden or not. */
  dropped: number
  byId: Map<string, Item>
  seen: Seen[]
  ready: boolean
  today: string
  showing: Showing
  show: (s: Showing) => void
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** Connected to Notion: without it nothing of yours can be kept. */
  linked: boolean
  bring: (file: File) => Promise<void>
  bringing: Bringing | null
  /** When an export was last added, on whichever device. */
  lastExport: { at: string; upTo: string } | null
  say: (id: string, patch: Partial<Mine>) => void
  mark: (id: string, keys: string[], m: Mark | null) => void
  addVisit: (v: Visit) => string | null
  setViewing: (id: string, patch: Partial<Pick<Viewing, 'where' | 'out' | 'at'>>) => void
  dropViewing: (v: Viewing) => void
  /** You remembered: these episodes, or the film, were watched about that day. Gives back how to undo it. */
  watched: (id: string, keys: string[], day: string) => (() => void) | null
  /** It was the episode it was noted as, whatever the app made of it. */
  asNoted: (v: Viewing) => void
  stremio: StremioState
  connectStremio: (by: { email: string; password: string } | { key: string }) => Promise<boolean>
  forgetStremio: () => void
  readStremioNow: () => Promise<void>
  /** Asked only if it is a while ago: when the app or the page about Stremio is opened. */
  lookAtStremio: () => void
  sync: SyncState
  syncNow: () => Promise<void>
  unsent: number
  /** Titles whose poster isn't in Notion yet. */ uncovered: number
  online: boolean
  toast: (t: ToastInput | string) => void
  toasts: ReturnType<typeof useToastStack>
  ask: (q: Question) => Promise<boolean>
  question: OpenQuestion | null
  store: KeyValueStore
  reload: () => Promise<void>
  erase: () => Promise<void>
}
const Ctx = createContext<Diary | null>(null)
export function useDiary(): Diary { const v = useContext(Ctx); if (!v) throw new Error('useDiary outside its provider'); return v }
export interface ProviderProps { children: ReactNode; store?: KeyValueStore; now?: () => Date; link?: Link; /** How Stremio is asked, for tests. */ stremio?: Ask; /** And its catalogue. */ catalogue?: AskCatalogue; /** And Wikidata, for the cast. */ credits?: AskCredits; /** And its posters. */ posterAt?: typeof askPoster }

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong.')
const SYNC_AFTER = 1500
/** And again this long after Notion couldn't be reached. */
const SYNC_AGAIN = 60_000
/** "Lantern Street S2 E1 to E3, A Cold Coast and 2 more". */
function inWords(vs: Viewing[], lib: Library): string {
  const said = [...new Set(vs.map((v) => v.title))].map((id) => [lib.titles.find((t) => t.id === id)?.title, runOf(vs.filter((v) => v.title === id))].filter(Boolean).join(' '))
  return said.length > 3 ? `${said.slice(0, 2).join(', ')} and ${said.length - 2} more` : list(said)
}
/** What the app made of an export, beside adding it. */
function whatWasDone(l: Library, x: Awaited<ReturnType<typeof readExport>>): Partial<Brought> {
  const ids = new Set(x.plays.map((p) => p.id))
  const vs = l.viewings.filter((v) => !v.gone && !v.out)
  return { filled: vs.filter((v) => v.by === 'app').length, righted: vs.filter((v) => v.was && v.trakt?.some((n) => ids.has(n))).length }
}
const oneTab = (fn: (signal: AbortSignal) => Promise<void>) => oneTabOf('end-credits:sync', fn)

export function DiaryProvider({ children, store: given, now = () => new Date(), link: givenLink, stremio: askS = askStremio, catalogue = askCatalogue, credits = askCredits, posterAt = askPoster }: ProviderProps) {
  const store = useMemo(() => given ?? indexedDbStore(DB), [given])
  const [settings, setSettings] = useState(loadSettings)
  const [showing, setShowing] = useState<Showing>('demo')
  const showingRef = useRef(showing)
  const [lib, setLib] = useState<Library>(EMPTY)
  const libRef = useRef(lib)
  const [ready, setReady] = useState(false)
  const [bringing, setBringing] = useState<Bringing | null>(null)
  const [lastExport, setLastExport] = useState<Diary['lastExport']>(null)
  const [sync, setSync] = useState<SyncState>({ state: 'off', refused: [] })
  const [{ key, own: ownKey }, setKey] = useState(loadKey)
  const [asking, setAsking] = useState<Omit<StremioState, 'on'>>({ busy: false })
  const [ask, question] = useConfirm()
  const online = useOnline()
  const toasts = useToastStack()
  const { push: pushToast } = toasts
  const toast = useCallback((t: ToastInput | string) => { pushToast(typeof t === 'string' ? { message: t } : t) }, [pushToast])
  const nowRef = useRef(now)
  nowRef.current = now
  const today = dayKey(now())
  const working = !!bringing && ['reading', 'asking', 'looking', 'writing'].includes(bringing.step)
  useBusy(working)

  /* ── the diary ───────────────────────────────────────────────────────── */
  const channel = useRef<BroadcastChannel | null>(null)
  const made = useRef(0)
  /** False when it couldn't be kept, and then a message has said so. The demo is made anew each time, and kept nowhere. */
  const change = useCallback(async (fn: (l: Library) => Library, where = showingRef.current): Promise<boolean> => {
    if (where === showingRef.current) { made.current += 1; libRef.current = fn(libRef.current); setLib(libRef.current) }
    if (where === 'demo') return true
    try {
      await store.update<Library>(LIBRARY, (l) => fn(l ?? EMPTY))
      channel.current?.postMessage('changed')
      return true
    } catch (e) { toast({ message: `Couldn’t save that: ${message(e)}`, tone: 'danger' }); return false }
  }, [store, toast])
  /** What is kept, with what another tab has put there. */
  const catchUp = useCallback(async () => {
    for (let n = -1; n !== made.current;) {
      n = made.current
      // Written back as it is, so that it waits for the changes still being written.
      const l = await store.update<Library>(LIBRARY, (x) => x ?? EMPTY)
      if (showingRef.current !== 'mine') return
      if (n === made.current && JSON.stringify(l) !== JSON.stringify(libRef.current)) { libRef.current = l; setLib(l) }
    }
  }, [store])
  const load = useCallback(async (s: Showing) => {
    const l = s === 'demo' ? settle(buildDemo(nowRef.current())) : (await store.get<Library>(LIBRARY)) ?? EMPTY
    showingRef.current = s
    libRef.current = l
    setLib(l)
    setShowing(s)
    setReady(true)
  }, [store])
  useEffect(() => {
    let here = true
    void (async () => {
      const chosen = readJson<unknown>(SHOWING_KEY, null)
      const own = await store.get<Library>(LIBRARY).catch(() => undefined)
      // A first visit opens on the demo, so the app is never an empty page.
      const s: Showing = chosen === 'demo' || chosen === 'mine' ? chosen : own?.titles.length || connected(loadSettings()) ? 'mine' : 'demo'
      if (here) await load(s)
    })().catch((e) => { toast({ message: message(e), tone: 'danger' }); setReady(true) })
    return () => { here = false }
  }, [load, store, toast])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const c = new BroadcastChannel(CHANNEL)
    channel.current = c
    c.onmessage = () => { if (showingRef.current === 'mine') void load('mine') }
    return () => { channel.current = null; c.close() }
  }, [load])
  const show = useCallback((s: Showing) => { writeJson(SHOWING_KEY, s); void load(s) }, [load])
  const updateSettings = useCallback((patch: Partial<Settings>) => { setSettings((s) => { const next = { ...s, ...patch }; saveSettings(next); return next }) }, [])

  /* ── Notion, which is the record ─────────────────────────────────────── */
  const linked = connected(settings) || !!givenLink
  const linkedRef = useRef(linked)
  linkedRef.current = linked
  const link = useMemo(() => givenLink ?? linkTo(settings.notionToken, settings.notionPage), [givenLink, settings.notionToken, settings.notionPage])
  const running = useRef<Promise<boolean> | null>(null)
  const again = useRef(false)
  /** What Notion has is known by now in this round, though what is new here may still be on its way there. */
  const heard = useRef(false)
  const listening = useRef<((known: boolean) => void)[]>([])
  const tellAll = (known: boolean) => { heard.current = known; for (const f of listening.current.splice(0)) f(known) }
  const round = useCallback(async (signal: AbortSignal) => {
    const mine = async (fn: (l: Library) => Library) => { if (!(await change(fn, 'mine'))) throw new Error('This device has no room left to work in.') }
    heard.current = false
    await catchUp()
    setSync((s) => ({ state: 'busy', refused: s.refused, adrift: s.adrift }))
    const { ids, said } = await setUp(link)
    const was = await store.get<string>(SENT_TO)
    // Databases made anew are as empty as another page: what isn't there wasn't deleted.
    const tables = await store.get<Partial<Ids>>(SENT_TABLES)
    const other = was && was !== link.page ? WHICH : WHICH.filter((w) => tables?.[w] && tables[w] !== ids[w])
    if (other.length) await mine((l) => elsewhere(l, other))
    if (was !== link.page) await store.set(SENT_TO, link.page)
    await store.set(SENT_TABLES, ids)
    const kept = async () => (showingRef.current === 'mine' ? libRef.current : (await store.get<Library>(LIBRARY)) ?? EMPTY)
    const got = await pull(link, ids, await kept())
    await mine((l) => settle(absorb(l, got)))
    tellAll(true)
    await discard(link, got.twins)
    // Another diary may have been opened meanwhile: what is sent is read from where it is kept.
    let now_ = await kept()
    const put = (f: (l: Library) => Library) => { now_ = f(now_); void change(f, 'mine') }
    const refused = await push(link, ids, {
      signal,
      library: () => (showingRef.current === 'mine' ? libRef.current : now_),
      titleSent: (id, nid, sent) => put((l) => ({ ...l, titles: nid ? l.titles.map((t) => (t.id === id ? markTitle(t, nid, sent) : t)) : l.titles.filter((t) => t.id !== id) })),
      viewingSent: (id, nid, sent) => put((l) => ({ ...l, viewings: nid ? l.viewings.map((v) => (v.id === id ? markViewing(v, nid, sent) : v)) : l.viewings.filter((v) => v.id !== id) })),
      onProgress: (done, total) => setSync((s) => ({ ...s, state: 'busy', done, total })),
    }, dayKey(nowRef.current()))
    const words = await store.get<string>(TO_SAY)
    if (words) { await tell(link, ids, words); await store.del(TO_SAY) }
    setLastExport(importSaid(words ?? said))
    setSync({ state: 'idle', refused, adrift: got.adrift })
  }, [link, change, store, catchUp])
  /** True once Notion and this device have the same. Asked for again while it runs, it goes round once more. */
  const syncing = useCallback((): Promise<boolean> => {
    if (!linkedRef.current) return Promise.resolve(false)
    if (running.current) { again.current = true; return running.current }
    const run = async (): Promise<boolean> => {
      let fine: boolean
      do {
        again.current = false
        // Said before its turn comes: another tab may be at it.
        setSync((s) => ({ state: 'busy', refused: s.refused, adrift: s.adrift }))
        try { await oneTab(round); fine = true } catch (e) {
          // This tab slept, and another one went on. What is left is done when its turn comes again.
          fine = tookOver(e)
          if (fine) again.current = true
          else setSync((s) => ({ state: 'failed', error: message(e), refused: s.refused, adrift: s.adrift }))
        }
      } while (again.current && fine)
      running.current = null
      tellAll(false)
      return fine
    }
    running.current = run()
    return running.current
  }, [round])
  /** True as soon as what Notion has is known here. Sending can take minutes, and nobody who only wants to read should wait for it. */
  const hearing = useCallback((): Promise<boolean> => {
    if (running.current && heard.current) return Promise.resolve(true)
    const known = new Promise<boolean>((f) => { listening.current.push(f) })
    if (!running.current) void syncing().then((fine) => { if (!fine) tellAll(false) })
    return known
  }, [syncing])
  const syncNow = useCallback(async () => { if (showingRef.current === 'mine') await syncing() }, [syncing])

  const unsent = useMemo(() => countUnsent(lib), [lib])
  const awake = ready && linked && online && showing === 'mine'
  useEffect(() => { if (!linked) setSync({ state: 'off', refused: [] }) }, [linked])
  useEffect(() => { if (awake) void syncNow() }, [awake, syncNow])
  useComeBack(now, () => { if (awake) void syncNow() })
  const stuck = sync.refused.length
  useEffect(() => {
    // What Notion refused is not sent again by itself, and an export sees to its own sending.
    if (!awake || unsent <= stuck || working) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AFTER)
    return () => clearTimeout(t)
  }, [awake, unsent, stuck, lib, working, syncNow])
  const failed = sync.state === 'failed'
  useEffect(() => {
    if (!awake || !failed || !unsent || working) return undefined
    const t = setTimeout(() => void syncNow(), SYNC_AGAIN)
    return () => clearTimeout(t)
  }, [awake, failed, unsent, working, syncNow])

  /* ── the catalogue ───────────────────────────────────────────────────── */
  const lookUp = settings.lookUp
  const looking = useRef(false)
  const lookedAt = useRef(0)
  /** What isn't known yet of the titles in this diary, or may have changed. Quiet: without it there is only less to say. */
  const lookAllUp = useCallback(async (l: Library, each?: (done: number, total: number) => void, all = false) => {
    const day = dayKey(nowRef.current())
    const titles = toAsk(l, day, all)
    return titles.length ? askAll(titles, day, catalogue, credits, (n) => each?.(n, titles.length)) : null
  }, [catalogue, credits])
  const settled = sync.state === 'idle'
  useEffect(() => {
    if (!awake || !lookUp || !settled || working || looking.current || nowRef.current().getTime() - lookedAt.current < STILL_FRESH) return
    looking.current = true
    lookedAt.current = nowRef.current().getTime()
    void (async () => {
      const all = (await store.get<number>(ASKED_FOR)) !== ASKS
      const got = await lookAllUp(libRef.current, undefined, all)
      if (showingRef.current !== 'mine') return
      if (got?.size) await change((l) => settle(learn(l, got, dayKey(nowRef.current()))), 'mine')
      // One or two that can't be had are no reason to ask for all of them again.
      if (all && (!got || (![...got.values()].some((x) => x?.thin) && got.size >= toAsk(libRef.current, '', true).length * 0.9))) await store.set(ASKED_FOR, ASKS)
    })().finally(() => { looking.current = false })
  }, [awake, lookUp, settled, working, lookAllUp, change, store])

  /* ── the posters, which Notion gets a copy of ────────────────────────── */
  const covering = useRef(false)
  const misses = useRef(0)
  /** Not to be had: asked again the next time the app is opened. */
  const bare = useRef(new Set<string>())
  const restful = awake && settled && !working && !unsent
  const restRef = useRef(restful)
  restRef.current = restful
  useEffect(() => {
    if (!restful || covering.current) return
    covering.current = true
    void (async () => {
      // One at a time, and only while there is nothing else to send. Whatever comes up goes first, and this goes on after it.
      for (let t; restRef.current && showingRef.current === 'mine' && (t = uncovered(libRef.current).find((x) => !bare.current.has(x.id)));) {
        const { id, notionId } = t
        try {
          const blob = await posterAt(posterUrl(t))
          if (!blob) { bare.current.add(id); continue }
          await link.attach(notionId!, blob)
          await change((l) => ({ ...l, titles: l.titles.map((x) => (x.id === id && x.notionId === notionId ? { ...x, cover: true as const } : x)) }), 'mine')
        } catch {
          // Away, or refused: three in a row, and it is left for another time.
          bare.current.add(id)
          if ((misses.current += 1) >= 3) return
          continue
        }
        misses.current = 0
      }
    })().finally(() => { covering.current = false })
  }, [restful, link, change, posterAt, lib])
  const uncoveredNow = useMemo(() => (awake ? uncovered(lib).length : 0), [awake, lib])

  /* ── the export from Trakt ───────────────────────────────────────────── */
  const mayChange = useCallback(() => {
    if (showingRef.current === 'demo' || linkedRef.current) return true
    toast({ message: 'Your diary is kept in Notion. Connect Notion first.', actionLabel: 'Connect', onAction: () => { location.hash = '#/settings' } })
    return false
  }, [toast])
  const bring = useCallback(async (file: File) => {
    if (showingRef.current !== 'mine' || !mayChange()) return
    let brought: Brought | undefined
    try {
      setBringing({ step: 'reading' })
      const x = await readExport(file)
      // First what Notion has: another device may have added this export already.
      setBringing({ step: 'asking' })
      if (!(await syncing())) { setBringing({ step: 'failed', error: 'Notion can’t be reached, so nothing was added. Try again when it can.' }); return }
      const taken = takeExport(libRef.current, x)
      brought = taken.brought
      // Before anything is written, so that each row goes to Notion once, and the days of broadcast can put the diary right.
      const got = lookUp ? await lookAllUp(taken.library, (done, total) => setBringing({ step: 'looking', brought, done, total })) : null
      lookedAt.current = nowRef.current().getTime()
      const today_ = dayKey(nowRef.current())
      if (!(await change((l) => { const t = takeExport(l, x).library; return settle(got ? learn(t, got, today_) : t) }, 'mine'))) { setBringing(null); return }
      brought = { ...brought, ...whatWasDone(libRef.current, x) }
      const upTo = x.plays.length ? dayKey(new Date(x.plays.at(-1)!.at)) : dayKey(nowRef.current())
      await store.set(TO_SAY, sayImport(nowRef.current().toISOString(), upTo))
      setBringing({ step: 'writing', brought })
      const sent = await syncing()
      setBringing({ step: sent && !countUnsent(libRef.current) ? 'done' : 'waiting', brought })
    } catch (e) { setBringing({ step: 'failed', brought, error: message(e) }) }
  }, [change, mayChange, store, syncing, lookUp, lookAllUp])
  // Sent in a later try: then it is done after all.
  useEffect(() => { if (bringing?.step === 'waiting' && sync.state === 'idle' && !unsent) setBringing((b) => b && { ...b, step: 'done' }) }, [bringing, sync.state, unsent])

  /* ── what you change ─────────────────────────────────────────────────── */
  const title = useCallback((id: string, fn: (t: Title) => Title) => void change((l) => settle({ ...l, titles: l.titles.map((t) => (t.id === id ? fn(t) : t)) })), [change])
  const say = useCallback((id: string, patch: Partial<Mine>) => { if (mayChange()) title(id, (t) => ({ ...t, mine: clean({ ...t.mine, ...patch }), unsent: { ...t.unsent, mine: true } })) }, [mayChange, title])
  const mark = useCallback((id: string, keys: string[], m: Mark | null) => {
    if (!mayChange()) return
    title(id, (t) => { const marks = { ...t.mine.marks }; for (const k of keys) if (m) marks[k] = m; else delete marks[k]; return { ...t, mine: clean({ ...t.mine, marks: Object.keys(marks).length ? marks : undefined }), unsent: { ...t.unsent, mine: true } } })
  }, [mayChange, title])
  /** How many times you saw it stands on the title's own row too. */
  const withTitle = (l: Library, id: string): Library => ({ ...l, titles: l.titles.map((t) => (t.id === id ? { ...t, gone: undefined, unsent: { ...t.unsent, facts: true } } : t)) })
  const addVisit = useCallback((v: Visit): string | null => {
    if (!mayChange()) return null
    const name = v.title.trim()
    const had = libRef.current.titles.find((t) => (v.id ? t.id === v.id : t.kind === v.kind && nameKey(t.title) === nameKey(name) && (!v.year || !t.year || Math.abs(t.year - v.year) <= 1)))
    const stamp = nowRef.current().getTime()
    const id = had?.id ?? `own-${hash([name, v.kind, stamp])}`
    const one: Viewing = clean({ id: `h${hash([id, v.day, v.season, v.episode, stamp])}`, title: id, at: v.day, season: v.season, episode: v.episode, where: v.where?.trim() || undefined, by: 'hand' as const, unsent: true as const })
    void change((l) => settle(withTitle({ titles: l.titles.some((t) => t.id === id) ? l.titles : [...l.titles, clean({ id, kind: v.kind, title: name, year: v.year, mine: {}, unsent: { facts: true as const, mine: true as const } })], viewings: [...l.viewings, one] }, id)))
    return id
  }, [change, mayChange])
  const viewing = useCallback((id: string, fn: (v: Viewing) => Viewing) => void change((l) => { const v = l.viewings.find((x) => x.id === id); return v ? settle(withTitle({ ...l, viewings: l.viewings.map((x) => (x.id === id ? fn(x) : x)) }, v.title)) : l }), [change])
  const setViewing = useCallback((id: string, patch: Partial<Pick<Viewing, 'where' | 'out' | 'at'>>) => { if (mayChange()) viewing(id, (v) => clean({ ...v, ...patch, ...(v.by === 'app' && !patch.out ? { by: 'hand' as const, about: undefined } : {}), unsent: true as const })) }, [mayChange, viewing])
  const asNoted = useCallback((v: Viewing) => { if (v.was && mayChange()) viewing(v.id, (x) => { const [season, episode] = epOf(v.was!); return clean({ ...x, season, episode, was: undefined, sure: true as const, name: undefined, released: undefined, unsent: true as const }) }) }, [mayChange, viewing])
  const watched = useCallback((id: string, keys: string[], day: string) => {
    if (!mayChange()) return null
    const stamp = nowRef.current().getTime()
    const rows = (keys.length ? keys : [null]).map((k): Viewing => { const [season, episode] = k ? epOf(k) : []; return clean({ id: `h${hash([id, day, season, episode, stamp])}`, title: id, at: day, season, episode, about: true as const, by: 'hand' as const, unsent: true as const }) })
    const ids = new Set(rows.map((v) => v.id))
    void change((l) => settle(withTitle({ ...l, viewings: [...l.viewings, ...rows] }, id)))
    return () => void change((l) => settle(withTitle({ ...l, viewings: l.viewings.flatMap((v) => (!ids.has(v.id) ? [v] : v.notionId ? [{ ...v, gone: true as const }] : [])) }, id)))
  }, [change, mayChange])
  const dropViewing = useCallback((v: Viewing) => {
    if (!mayChange()) return
    if (v.by === 'app') {
      const k = epKey(v.season!, v.episode!)
      mark(v.title, [k], 'skipped')
      toast({ message: 'Removed from your diary', actionLabel: 'Undo', onAction: () => mark(v.title, [k], null) })
      return
    }
    // Only marked: its row in Notion goes at the next sync, and Undo takes the mark off. A title nothing else holds goes along.
    const alone = (l: Library) => { const t = l.titles.find((x) => x.id === v.title); return !!t && t.id.startsWith('own-') && !t.mine.note && !l.viewings.some((x) => x.title === v.title && x.id !== v.id && !x.gone) }
    void change((l) => { const last = alone(l); const next = withTitle({ ...l, viewings: l.viewings.map((x) => (x.id === v.id ? { ...x, gone: true as const } : x)) }, v.title); return last ? { ...next, titles: next.titles.map((t) => (t.id === v.title ? { ...t, gone: true as const } : t)) } : next })
    const own = libRef.current.titles.find((t) => t.id === v.title)
    toast({ message: 'Removed from your diary', actionLabel: 'Undo', onAction: () => void change((l) => {
      const row = l.viewings.find((x) => x.id === v.id)
      const back: Viewing = { ...v, notionId: row?.notionId, gone: undefined, unsent: true }
      const titles = l.titles.some((t) => t.id === v.title) || !own ? l.titles : [...l.titles, { ...own, notionId: undefined, unsent: { facts: true as const, mine: true as const } }]
      return withTitle({ titles, viewings: row ? l.viewings.map((x) => (x.id === v.id ? back : x)) : [...l.viewings, back] }, v.title)
    }) })
  }, [change, mark, mayChange, toast])

  /* ── Stremio, which is only ever read ────────────────────────────────── */
  const askedAt = useRef(0)
  useEffect(() => { if (key) void store.get<string>(ASKED).then((at) => { if (at) setAsking((was) => (was.at ? was : { ...was, at })) }) }, [key, store])
  const reading = useRef(false)
  const workingRef = useRef(working)
  workingRef.current = working
  /** `quiet`: asked by the app itself, which then only speaks up about what it added. */
  const readWith = useCallback(async (k: string, quiet = false) => {
    if (showingRef.current !== 'mine' || !k || reading.current || !mayChange()) return
    const at = nowRef.current()
    reading.current = true
    askedAt.current = at.getTime()
    setAsking((was) => ({ at: was.at, busy: true }))
    try {
      if (workingRef.current) throw new Error('Your export is still being sent to Notion. Try again when it’s done.')
      // First what Notion has: another device may have asked since, and added what it found.
      if (!(await hearing())) throw new Error('Notion can’t be reached, so Stremio wasn’t checked.')
      const items = await readStremio(k, dayKey(nowRef.current()), askS)
      if (!items.length && libRef.current.titles.filter((t) => t.stremio).length > 5) { setAsking((was) => ({ at: was.at, busy: false, error: 'Stremio returned an empty library. That’s probably a glitch, so nothing was changed.' })); return }
      const since = await store.get<string>(ASKED)
      const { added, left, seen: caught } = takeStremio(libRef.current, items, since)
      if (showingRef.current !== 'mine') return
      if (!(await change((l) => settle(takeStremio(l, items, since).library), 'mine'))) { setAsking((was) => ({ at: was.at, busy: false })); return }
      await store.set(ASKED, at.toISOString())
      setAsking({ busy: false, at: at.toISOString() })
      if (caught.length) toast({ message: `Added from Stremio: ${inWords(caught, libRef.current)}.`, actionLabel: 'See', onAction: () => { location.hash = '#/diary' } })
      else if (!quiet) toast(`${plural(items.length, 'title')} updated from Stremio.${added ? ` ${added} new.` : ''}${left ? ` ${left} no longer there.` : ''}`)
    } catch (e) { askedAt.current = 0; setAsking((was) => ({ at: was.at, busy: false, error: message(e) })) } finally { reading.current = false }
  }, [askS, change, mayChange, store, hearing, toast])
  const connectStremio = useCallback(async (by: { email: string; password: string } | { key: string }) => {
    setAsking((was) => ({ at: was.at, busy: true }))
    try {
      const k = 'key' in by ? by.key : await signIn(by.email, by.password, askS)
      if (!k) throw new Error('There’s no key in what you pasted.')
      // Tried before it is kept.
      if ('key' in by) await readStremio(k, dayKey(nowRef.current()), askS)
      const kept = { key: k, own: !('key' in by) }
      saveKey(kept); setKey(kept)
      await readWith(k)
      return true
    } catch (e) { setAsking((was) => ({ at: was.at, busy: false, error: message(e) })); return false }
  }, [askS, readWith])
  const forgetStremio = useCallback(() => {
    // The key stops working too. Not a pasted one: the window it came from would be signed out with it.
    if (key && ownKey) void askS('logout', { authKey: key }).catch(() => {})
    const none = { key: '', own: false }
    saveKey(none); setKey(none); setAsking({ busy: false })
  }, [askS, key, ownKey])
  const readStremioNow = useCallback(() => readWith(key), [readWith, key])
  // Each time the app is opened, or looked at again, and never while an export is on its way.
  const mayLook = awake && !!key && !working
  const lookAtStremio = useCallback(() => { if (mayLook && document.visibilityState === 'visible' && nowRef.current().getTime() - askedAt.current >= STILL_FRESH) void readWith(key, true) }, [mayLook, key, readWith])
  useEffect(() => {
    lookAtStremio()
    document.addEventListener('visibilitychange', lookAtStremio)
    return () => document.removeEventListener('visibilitychange', lookAtStremio)
  }, [lookAtStremio])

  const reload = useCallback(() => load(showingRef.current), [load])
  const erase = useCallback(async () => {
    if (showingRef.current === 'mine') { await store.replace(await store.keys(), []); setBringing(null); setLastExport(null) }
    await load(showingRef.current)
  }, [store, load])
  useEffect(() => { let here = true; void lightUp(showing === 'mine' ? store : null, [], () => '', () => here); return () => { here = false } }, [showing, store])

  // What is only waiting to be taken out of Notion is no longer on any screen.
  const all = useMemo(() => itemsOf(lib, today), [lib, today])
  const items = useMemo(() => (settings.hideDropped ? all.filter((i) => i.state !== 'dropped') : all), [all, settings.hideDropped])
  const byId = useMemo(() => new Map(all.map((i) => [i.t.id, i])), [all])
  const dropped = useMemo(() => all.filter((i) => i.state === 'dropped').length, [all])
  const seen = useMemo(() => { const of = diaryOf(lib); return settings.hideDropped ? of.filter((s) => byId.get(s.t.id)?.state !== 'dropped') : of }, [lib, byId, settings.hideDropped])
  const value: Diary = {
    lib, items, dropped, byId, seen, ready, today, showing, show, settings, updateSettings, linked, bring, bringing, lastExport, say, mark, addVisit, setViewing, dropViewing, watched, asNoted,
    stremio: { on: !!key, ...asking }, connectStremio, forgetStremio, readStremioNow, lookAtStremio, sync, syncNow, uncovered: uncoveredNow, unsent: linked && showing === 'mine' ? unsent : 0, online, toast, toasts, ask, question, store, reload, erase,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
