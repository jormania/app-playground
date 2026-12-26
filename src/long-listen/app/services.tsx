import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToastStack, ToastStack } from '../../ds'
import { Repo, indexedDbStore, memoryStore } from '../store/repo'
import { Journey } from '../curation/journey'
import { CuratorUnavailable, type CuratorClient } from '../curation/api'
import { directCurator, promptVersions } from '../curator/curator'
import { SpotifyClient } from '../spotify/client'
import { completeSignIn, isCallback, SpotifyAuthError } from '../spotify/auth'
import { syncRecentPlays, verifyEverything } from '../spotify/verify'
import { refreshSpotifyDetails } from '../spotify/refresh'
import { NotebookHeld, backRoomPage, relayCaller, sideRoomPage, syncToNotion, type NotionCall } from '../notion/mirror'
import { CopyElsewhere, copyState, keepCopy, readCopy, relayFiles, type Copy, type Files } from '../notion/copy'
import { replaceJourney } from './restore'
import { parseNotionId } from '../../shared/notionId'
import { demoCurator } from '../dev/demoCurator'
import { SETTINGS_KEY, THEME_KEY, loadSettings, saveSettings, type Settings } from './settings'
import { recordUsage } from './usage'
import { onClaudeKeyChange } from '../../shared/claudeKey'
import { applyTheme } from './theme'
import { useSystemThemeFollow } from '../../shared/theme'
import type { ListeningWeek } from '../domain/week'
import { ROOMS, databaseOf, neighboursOf, type Room } from './room'
import { curatorIn, otherRoomContext, roomsContext } from '../curation/otherRoom'

export interface Services {
  /** The room the app is in (app/room.ts): every repo, journey and curator below is this room's. */
  room: Room
  /** Into the other room: the whole app turns, and comes back to where it was left there. */
  switchRoom: (to: Room, opts?: { here?: boolean }) => void
  repo: Repo
  journey: Journey
  /** The main hall's next room (the side room; from the side room or the back room, the main hall): where "Move it to the side room" sends an evening. */
  elsewhere: { room: Room; repo: Repo; journey: Journey }
  /** Every other room's journey, for what must reach them while this one is open: listening heard through, a link into one. */
  others: { room: Room; repo: Repo; journey: Journey }[]
  curator: CuratorClient
  spotify: SpotifyClient
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** Bumped whenever stored data changes, so views reload. */
  version: number
  bump: () => void
  /** The versions of the curator's prompts, for Settings → About. */
  prompts: Record<string, string>
  /** Can the curator be asked anything right now? (A key, or the demo.) */
  curatorReady: boolean
  /** Where the Notion notebook is written, if anywhere. */
  notion: { call: NotionCall; files: Files; pageId: string } | null
  testSpotify: () => Promise<{ name: string; devices: { name: string; type: string; active: boolean }[] }>
  /** `held`: the notebook holds what this device doesn't, and waits for the listener's word (notion/mirror.ts). */
  notionState: { syncing: boolean; error?: string; lastSync?: string; held?: NotebookHeld['why'] | 'copy'; copy?: Copy; copyError?: string }
  syncNotion: (opts?: { takeOver?: boolean }) => Promise<void>
  /** Put the newest copy in Notion in this room's place (notion/copy.ts). Throws with nothing changed. */
  restoreCopy: () => Promise<void>
  syncSpotify: () => Promise<number>
  say: (message: string, tone?: 'neutral' | 'success' | 'danger') => void
  week: ListeningWeek
}

const Ctx = createContext<Services | null>(null)

export function useServices(): Services {
  const s = useContext(Ctx)
  if (!s) throw new Error('useServices outside ServicesProvider')
  return s
}

// One store per room per page, each in a database of its own (app/room.ts): the side room's journey can
// never be read or written through the journal's, nor the other way round.
const sharedRepos = new Map<Room, Repo>()
function repoSingleton(room: Room): Repo {
  let r = sharedRepos.get(room)
  if (!r) { r = new Repo(indexedDbStore(databaseOf(room))); sharedRepos.set(room, r) }
  return r
}
// A journal handed in (tests, the audit) without the other rooms gets them on memory beside it, kept across switches.
const roomsBeside = new WeakMap<Repo, Map<Room, Repo>>()
function besideOf(journal: Repo, room: Room): Repo {
  let m = roomsBeside.get(journal)
  if (!m) { m = new Map(); roomsBeside.set(journal, m) }
  let r = m.get(room)
  if (!r) { r = new Repo(memoryStore()); m.set(room, r) }
  return r
}

// One Spotify session per page, like the repo. It reads the Client ID fresh
// from settings whenever it needs to refresh a token.
let sharedSpotify: SpotifyClient | null = null
function spotifySingleton(): SpotifyClient {
  if (!sharedSpotify) sharedSpotify = new SpotifyClient(() => loadSettings().spotifyClientId)
  return sharedSpotify
}

/** The jobs the listener waits on with a button pressed: the ones whose long waits are worth a word. */
const WAITED_ON = new Set(['themes', 'programme', 'compare', 'season', 'prepare', 'concert'])
export const SLOW_AFTER_MS = 30_000

/**
 * What the listener is told while the curator works: once, if a job they're
 * waiting on runs past half a minute, and once if the first answer wouldn't
 * do and it is asked again — the two reasons a wait runs long, said as they
 * happen rather than left to a button that only says "building it…".
 */
export function curatorProgress(tell: (message: string) => void, slowAfterMs = SLOW_AFTER_MS) {
  const timers = new Map<string, ReturnType<typeof setTimeout>[]>()
  return (op: string, phase: 'start' | 'retry' | 'end') => {
    if (!WAITED_ON.has(op)) return
    const list = timers.get(op) ?? []
    if (phase === 'start') {
      list.push(setTimeout(() => tell('Still with the curator — a full programme can take a minute or two.'), slowAfterMs))
      timers.set(op, list)
    } else if (phase === 'retry') {
      tell('The curator is checking its first answer and asking once more — a little longer.')
    } else {
      const t = list.shift()
      if (t) clearTimeout(t)
    }
  }
}

export function ServicesProvider({ children, repo: injectedRepo, sideRepo: injectedSide, backRepo: injectedBack, curator: injectedCurator, room = 'journal', switchRoom = () => {} }: {
  children: ReactNode; repo?: Repo; sideRepo?: Repo; backRepo?: Repo; curator?: CuratorClient; room?: Room; switchRoom?: (to: Room, opts?: { here?: boolean }) => void
}) {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [version, setVersion] = useState(0)
  const [notionState, setNotionState] = useState<Services['notionState']>({ syncing: false })
  const { toasts, push, dismiss } = useToastStack()
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const repos = useMemo<Record<Room, Repo>>(() => {
    const journal = injectedRepo ?? repoSingleton('journal')
    return {
      journal,
      side: injectedSide ?? (injectedRepo ? besideOf(injectedRepo, 'side') : repoSingleton('side')),
      back: injectedBack ?? (injectedRepo ? besideOf(injectedRepo, 'back') : repoSingleton('back')),
    }
  }, [injectedRepo, injectedSide, injectedBack])
  const repo = repos[room]
  const sayRef = useRef<(m: string) => void>(() => {})
  const [progress] = useState(() => curatorProgress((m) => sayRef.current(m)))
  const base = useMemo<CuratorClient>(
    // DEV, written out, so a production build leaves the demo's canned programmes out altogether.
    () => injectedCurator ?? (import.meta.env.DEV && settings.demo ? demoCurator() : directCurator(() => settingsRef.current.anthropicKey, { onUsage: (op, model, usage) => recordUsage(model, usage, new Date(), op), onProgress: progress })),
    [injectedCurator, settings.demo, progress],
  )
  // The same curator in either room; the side room's calls carry its brief (curation/otherRoom.ts).
  const curator = useMemo(() => curatorIn(room, base), [room, base])
  const journey = useMemo(
    () => new Journey(repo, curator, { timeZone: settings.timeZone, room, rooms: () => roomsContext(room, (r) => otherRoomContext(repos[r], r)) }),
    [repo, curator, settings.timeZone, repos, room],
  )
  const others = useMemo(
    () => ROOMS.filter((r) => r !== room)
      .sort((a, b) => (neighboursOf(room).indexOf(a) + 1 || 9) - (neighboursOf(room).indexOf(b) + 1 || 9))
      .map((r) => ({ room: r, repo: repos[r], journey: new Journey(repos[r], curatorIn(r, base), { timeZone: settings.timeZone, room: r }) })),
    [room, repos, base, settings.timeZone],
  )
  const elsewhere = others[0]
  const spotify = spotifySingleton()
  const bump = useCallback(() => setVersion((v) => v + 1), [])
  const say = useCallback((message: string, tone: 'neutral' | 'success' | 'danger' = 'neutral') => { push({ message, tone }) }, [push])
  sayRef.current = say

  // Merged into what is saved now, not this tab's copy: another tab (or the installed app beside a browser
  // tab) may have changed something since — a key added there must not be written back as blank from here.
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...loadSettings(), ...patch }
    saveSettings(next)
    setSettings(next)
  }, [])
  // And a change made in another tab shows here at once.
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === SETTINGS_KEY || e.key === THEME_KEY || e.key === null) setSettings(loadSettings()) }
    window.addEventListener('storage', on)
    const off = onClaudeKeyChange(() => setSettings(loadSettings()))
    return () => { window.removeEventListener('storage', on); off() }
  }, [])

  useEffect(() => applyTheme(settings.theme), [settings.theme])
  useEffect(() => { document.documentElement.dataset.textSize = settings.textSize }, [settings.textSize])
  // The look, on the root for both rooms at once (editorial.module.css, "The stage look"): the redesign, or the classic programme.
  useEffect(() => { document.documentElement.dataset.look = settings.look }, [settings.look])
  useSystemThemeFollow(settings.theme === 'system', () => applyTheme('system'))

  // The listener's own Notion token, through the shared /api/notion relay.
  const ownPage = parseNotionId(settings.notionPage)
  const notion = useMemo<Services['notion']>(() => {
    if (settings.notionToken.trim() && ownPage) return { call: relayCaller(settings.notionToken.trim()), files: relayFiles(settings.notionToken.trim()), pageId: ownPage }
    return null
  }, [settings.notionToken, ownPage])

  const curatorReady = settings.demo || Boolean(settings.anthropicKey.trim())

  const testSpotify = useCallback(async () => {
    const me = await spotify.me()
    return { name: me.name, devices: await spotify.devices().catch(() => []) }
  }, [spotify])

  // Set when the last sync failed, so the connection's return tries again (below).
  const notionFailed = useRef(false)
  // Set once a sync has gone through: until then, whether this device may write at all isn't known.
  const mayCopy = useRef(false)
  const heldSaid = useRef(false)
  // The side room writes to a notebook of its own, a page inside the journal's (notion/mirror.ts).
  const notebookPage = useCallback(async (n: NonNullable<Services['notion']>) => (room === 'side' ? await sideRoomPage(n.call, n.pageId, repo) : room === 'back' ? await backRoomPage(n.call, n.pageId, repo) : n.pageId), [room, repo])
  const syncNotion = useCallback(async ({ takeOver = false }: { takeOver?: boolean } = {}) => {
    if (!notion) return
    mayCopy.current = false
    setNotionState((s) => ({ ...s, syncing: true, error: undefined, held: undefined, copy: undefined, copyError: undefined }))
    try {
      const page = await notebookPage(notion)
      // Another device carried on since: the notebook too would go back to how things were here.
      const copies = await copyState(notion.call, repo, page, notion.files)
      if (copies.kind === 'elsewhere' && !takeOver) throw new CopyElsewhere(copies.copies.at(-1)!)
      await syncToNotion(notion.call, repo, page, journey.currentWeek().key, { concerts: room === 'journal', takeOver })
      notionFailed.current = false
      // After the notebook, so the copy knows which pages its rows are on. A copy that fails doesn't undo it.
      const copyError = await keepCopy(notion.call, notion.files, repo, page, room, { takeOver }).then(() => undefined, (e: unknown) => {
        if (e instanceof CopyElsewhere) throw e
        return 'The backup copy couldn’t be saved to Notion just now. It is tried again after your next change.'
      })
      mayCopy.current = true
      setNotionState({ syncing: false, lastSync: new Date().toISOString(), copyError })
    } catch (e) {
      notionFailed.current = true
      if (e instanceof NotebookHeld || e instanceof CopyElsewhere) {
        setNotionState({ syncing: false, error: e.message, ...(e instanceof CopyElsewhere ? { held: 'copy', copy: e.copy } : { held: e.why }) })
        // Settings shows it in the Notion card; anywhere else it would go unseen.
        // Once a visit: Settings holds it after that.
        if (!window.location.hash.startsWith('#/settings') && !heldSaid.current) { heldSaid.current = true; say(`${e.message} See Notion in Settings.`, 'danger') }
        return
      }
      setNotionState({ syncing: false, error: e instanceof CuratorUnavailable ? e.message : 'Notion couldn’t be updated just now.' })
    }
  }, [notion, repo, journey, room, say, notebookPage])

  const restoreCopy = useCallback(async () => {
    if (!notion) return
    const page = await notebookPage(notion)
    const { data, accept } = await readCopy(notion.call, notion.files, repo, page, room)
    await replaceJourney(repo, data, room, settings.timeZone, notion.call)
    await accept()
    bump()
    void syncNotion()
  }, [notion, notebookPage, repo, room, settings.timeZone, bump, syncNotion])

  // What happens during a visit reaches the copy a minute after it settles, not at the next visit.
  useEffect(() => {
    if (!notion) return
    const t = setTimeout(() => {
      if (!mayCopy.current || navigator.onLine === false) return
      void notebookPage(notion).then((page) => keepCopy(notion.call, notion.files, repo, page, room)).then(
        (saved) => { if (saved) setNotionState((s) => ({ ...s, copyError: undefined })) },
        (e: unknown) => {
          if (!(e instanceof CopyElsewhere)) return
          mayCopy.current = false
          setNotionState((s) => ({ ...s, error: e.message, held: 'copy', copy: e.copy }))
        },
      )
    }, 60_000)
    return () => clearTimeout(t)
  }, [version, notion, notebookPage, repo, room])

  // Both rooms' listening, whichever is open: Spotify keeps only the last fifty plays, and a side-room album
  // heard while the journal was on screen must still reach the side room's journey.
  const syncSpotify = useCallback(
    () => Promise.all([syncRecentPlays(repo, spotify), ...others.map((o) => syncRecentPlays(o.repo, spotify).catch(() => 0))]).then(([n]) => { if (n) bump(); return n }),
    [spotify, repo, others, bump],
  )

  // Once per load: finish a Spotify sign-in, learn what the server offers,
  // pick up recent Spotify listening. None of these may block reading.
  useEffect(() => {
    if (isCallback(window.location.search)) {
      const search = window.location.search
      history.replaceState(null, '', `${window.location.pathname}#/settings`)
      completeSignIn(search)
        .then((t) => { spotify.setTokens(t); say('Spotify is connected.', 'success'); bump() })
        .catch((e) => say(e instanceof SpotifyAuthError ? e.message : 'Spotify sign-in didn’t complete.', 'danger'))
    }
  }, [spotify, say, bump])

  // Recent Spotify listening: on load, and again whenever the app comes back to
  // the foreground — an installed app resumed from the background never reloads,
  // and Spotify only keeps the last fifty plays. At most once every two minutes.
  useEffect(() => {
    let last = 0
    const look = () => {
      // Offline, nothing is tried (and the two minutes don't start): the connection's return looks instead.
      if (document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() - last < 120_000) return
      last = Date.now()
      syncSpotify().catch(() => {})
    }
    look()
    document.addEventListener('visibilitychange', look)
    window.addEventListener('online', look)
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('online', look) }
  }, [syncSpotify])

  // Once per device: reactions filed under a curator's recording that a stand-in played in place of move to the stand-in.
  // Then feedback left unread when the app last closed (taste is read in batches, see
  // Journey.scheduleTasteReading) is read once now, in one request. In that order:
  // the taste reader should be told about the recording that was heard, not the one
  // the repair is about to move the reaction from. (The repair is once per device,
  // so running it again when the key arrives costs a single read.)
  useEffect(() => {
    void (async () => {
      const moved = await journey.repairStandInFeedback().catch(() => 0)
      // Sittings filed into a thread before evenings of their own existed move out to the week's timeline, once.
      const settled = await journey.settleEvenings().catch(() => 0)
      // Directions still on offer in a week that has ended are left open (never asked for, never taken).
      const leftOpen = await journey.leaveOpenWhatWeeksLeft().catch(() => 0)
      if (moved || settled || leftOpen) bump()
      if (!curatorReady) return
      const read = await journey.interpretPendingFeedback().catch(() => 0)
      // Once: closing notes written before skips were told apart from music not yet reached.
      const rewritten = await journey.rewriteClosingNotesForSkips().catch(() => 0)
      if (read || rewritten) bump()
    })()
  }, [journey, curatorReady, bump])

  // When the matcher has changed, every programme's recordings are looked at again, once, in the background:
  // the Library and the Journal hear the corrected recording too, not only the week opened (spotify/verify.ts).
  useEffect(() => {
    if (!spotify.connected || navigator.onLine === false) return
    let live = true
    // A little after the start: the page opened looks its own week up first, and the two together would
    // ask Spotify for five lookups at once.
    // Then Spotify's details older than a month are read again (spotify/refresh.ts): they are not kept indefinitely.
    const t = setTimeout(() => {
      void verifyEverything(repo, spotify, () => { if (live) bump() })
        .catch(() => 0)
        .then(() => refreshSpotifyDetails(repo, spotify))
        .then((n) => { if (n && live) bump() })
        .catch(() => {})
    }, 15_000)
    return () => { live = false; clearTimeout(t) }
  }, [repo, spotify, spotify.connected, bump])

  // Spotify ends sign-ins after six months; say so once, plainly, and let views re-read.
  useEffect(() => spotify.onSignedOut((message) => { say(message, 'danger'); bump() }), [spotify, say, bump])

  const notionOnce = useRef(false)
  useEffect(() => {
    if (!notion || notionOnce.current) return
    // Offline, it waits for the connection rather than failing: the mirror catches up when it can.
    const start = () => { notionOnce.current = true; void syncNotion() }
    if (navigator.onLine !== false) { start(); return }
    window.addEventListener('online', start, { once: true })
    return () => window.removeEventListener('online', start)
  }, [notion, syncNotion])

  // A sync that began online and failed part-way (the connection dropped under
  // it) is tried again when the connection returns — as the first sync waits
  // for it above, and as Spotify's listening check retries on 'online'.
  // Otherwise the mirror stayed behind until the next reload.
  useEffect(() => {
    if (!notion) return
    const retry = () => { if (notionFailed.current) void syncNotion() }
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [notion, syncNotion])

  const value: Services = {
    room, switchRoom, elsewhere, others,
    repo, journey, curator, spotify, settings, updateSettings, version, bump, prompts: promptVersions(),
    curatorReady, notion, testSpotify,
    notionState, syncNotion, restoreCopy, syncSpotify, say, week: journey.currentWeek(),
  }
  return (
    <Ctx.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </Ctx.Provider>
  )
}

/** Load something from the store, again whenever data changes. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: unknown; loading: boolean; retry: () => void } {
  const { version } = useServices()
  const [state, setState] = useState<{ data: T | undefined; error: unknown; loading: boolean }>({ data: undefined, error: undefined, loading: true })
  // "Try again" on a failed load: the same load, once more.
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true }))
    load().then(
      (data) => { if (live) setState({ data, error: undefined, loading: false }) },
      (error) => { if (live) setState({ data: undefined, error, loading: false }) },
    )
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, attempt, ...deps])
  return { ...state, retry: () => setAttempt((n) => n + 1) }
}
