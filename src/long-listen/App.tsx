import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { BookA, BookOpen, ChartNoAxesColumn, Settings2 } from 'lucide-react'
import { ServicesProvider, useLoad, useServices } from './app/services'
import { firstWeekKey, journeyWeekNumber, weekShortLabel } from './domain/week'
import { href, restoreScroll, toTopIfHere, useRoute, type Route } from './app/router'
import { ROOMS, ROOM_LABEL, ROOM_NAME, currentRoom, enterRoom, keyIn, type Room } from './app/room'
import { readSessionJson, writeSessionJson } from '../shared/storage'
import { GUIDE_URL } from './app/links'
import { useNewVersion } from '../shared/freshness'
import { LandedPrompt } from './components/LandedPrompt'
import { NowListening } from './components/NowListening'
import { HeardWitness } from './app/HeardWitness'
import { WeekScreen } from './screens/Week'
import { ProgrammeScreen } from './screens/Programme'
import { ListenModeScreen } from './screens/ListenMode'
import { JournalScreen } from './screens/Journal'

// This week, a programme, Listen along and the Journal come with the app; every other page is its own file, fetched
// when first opened and, a few seconds after start, in the background — so the service worker holds them all for
// offline reading, and the first screen draws without them (26 December 2026, the optimisation audit).
const PAGES = {
  library: () => import('./screens/Library'),
  threads: () => import('./screens/Threads'),
  notebook: () => import('./screens/Notebook'),
  settings: () => import('./screens/Settings'),
  concerts: () => import('./screens/Concerts'),
  before: () => import('./screens/Before'),
  composer: () => import('./screens/Composer'),
  performer: () => import('./screens/Performer'),
  season: () => import('./screens/Season'),
  words: () => import('./screens/Words'),
  stats: () => import('./screens/Stats'),
}
const LibraryScreen = lazy(() => PAGES.library().then((m) => ({ default: m.LibraryScreen })))
const ThreadsScreen = lazy(() => PAGES.threads().then((m) => ({ default: m.ThreadsScreen })))
const NotebookScreen = lazy(() => PAGES.notebook().then((m) => ({ default: m.NotebookScreen })))
const SettingsScreen = lazy(() => PAGES.settings().then((m) => ({ default: m.SettingsScreen })))
const ConcertsScreen = lazy(() => PAGES.concerts().then((m) => ({ default: m.ConcertsScreen })))
const ConcertScreen = lazy(() => PAGES.concerts().then((m) => ({ default: m.ConcertScreen })))
const BeforeScreen = lazy(() => PAGES.before().then((m) => ({ default: m.BeforeScreen })))
const ComposerScreen = lazy(() => PAGES.composer().then((m) => ({ default: m.ComposerScreen })))
const PerformerScreen = lazy(() => PAGES.performer().then((m) => ({ default: m.PerformerScreen })))
const SeasonScreen = lazy(() => PAGES.season().then((m) => ({ default: m.SeasonScreen })))
const WordsScreen = lazy(() => PAGES.words().then((m) => ({ default: m.WordsScreen })))
const StatsScreen = lazy(() => PAGES.stats().then((m) => ({ default: m.StatsScreen })))

/** Every page fetched once the first has drawn: offline, none is missing. */
function useEveryPage(): void {
  useEffect(() => {
    const t = setTimeout(() => { for (const load of Object.values(PAGES)) void load().catch(() => {}) }, 4000)
    return () => clearTimeout(t)
  }, [])
}
import type { Repo } from './store/repo'
import type { CuratorClient } from './curation/api'
import { SyncBanner } from '../shared/SyncBanner'
import { useOnline } from '../shared/useOnline'
import s from './styles/editorial.module.css'
import { setTitle } from './app/title'

const STATIC_TITLES: Partial<Record<Route['name'], string>> = {
  week: 'This week', journal: 'Journal', library: 'Library', threads: 'Threads', notebook: 'Notebook', concerts: 'Concerts', settings: 'Settings', words: 'Words', stats: 'Stats',
}

const NAV: { route: Route; label: string }[] = [
  { route: { name: 'week' }, label: 'This week' },
  { route: { name: 'journal' }, label: 'Journal' },
  { route: { name: 'library' }, label: 'Library' },
  { route: { name: 'threads' }, label: 'Threads' },
  { route: { name: 'notebook' }, label: 'Notebook' },
]

/** Where a room was left, for the tab's life: going back to it opens there, read as far as it was. */
const PLACE_KEY = 'long-listen:room-place'
type Place = { hash: string; y: number }
const placeOf = (room: Room): Place | null => {
  const v = readSessionJson<Place | null>(keyIn(room, PLACE_KEY), null)
  return v && typeof v.hash === 'string' && typeof v.y === 'number' ? v : null
}
/** The place to scroll to once the room just entered has drawn. */
let arriving: number | null = null

/** The screens that are the main hall's alone (app/room.ts): a link to one, opened in another room, opens in the main hall. */
const JOURNAL_ONLY = new Set<Route['name']>(['concerts', 'concert', 'season', 'before'])

/**
 * The three rooms, side by side under the icons: the one you're in, and the others a tap away. Each is named by
 * its first word, the second ("hall", "room") set very small after it, so the three sit on one row (26 December 2026).
 */
function RoomSwitch() {
  const { room, switchRoom } = useServices()
  return (
    <span className={s.roomSwitch} role="group" aria-label="Room">
      {ROOMS.map((r) => {
        const [first, ...rest] = ROOM_LABEL[r].split(' ')
        return (
          <button key={r} type="button" className={`${s.roomOption} ${room === r ? s.roomOn : ''}`} aria-pressed={room === r} aria-label={ROOM_LABEL[r]} onClick={() => switchRoom(r)}>
            {first}{rest.length > 0 && <span className={s.roomWord} aria-hidden="true"> {rest.join(' ')}</span>}
          </button>
        )
      })}
    </span>
  )
}

function Shell() {
  const route = useRoute()
  const online = useOnline()
  useEveryPage()
  const { week, settings, repo, room, others, switchRoom } = useServices()
  // Back in a room: where it was left, once its page has drawn (restoreScroll waits for the page to be long enough).
  useEffect(() => {
    if (arriving === null) return
    const y = arriving
    arriving = null
    restoreScroll(y)
  }, [])
  // A link into the other room (a programme or a work of the side room's, opened from the journal, or the
  // journal's concerts from the side room) opens in that room, where the page is.
  useEffect(() => {
    if (room !== 'journal' && JOURNAL_ONLY.has(route.name)) { switchRoom('journal', { here: true }); return }
    const id = route.name === 'programme' ? route.id : route.name === 'listen' ? route.programmeId : undefined
    if (!id) return
    let live = true
    void (async () => {
      if (await repo.programmes.get(id)) return
      for (const o of others) {
        if (!live) return
        if (await o.repo.programmes.get(id)) { switchRoom(o.room, { here: true }); return }
      }
    })().catch(() => {})
    return () => { live = false }
  }, [route, repo, others, room, switchRoom])
  // Weeks count from the journey's first, not the calendar's (2026-11-10): "Week 3", never "Week 46".
  const { data: first } = useLoad(async () => firstWeekKey((await repo.weeks.all()).map((w) => w.weekKey), week.key), [week.key])
  const weekNumber = journeyWeekNumber(first ?? week.key, week.key)
  const active = route.name === 'programme' || route.name === 'listen' ? 'week' : route.name === 'concerts' || route.name === 'concert' || route.name === 'season' ? 'journal' : route.name === 'before' ? 'week' : route.name === 'composer' || route.name === 'performer' ? 'library' : route.name
  const navRef = useRef<HTMLElement>(null)
  // The screens that are always the same thing are named here; one showing a work, a programme or a
  // concert names itself (app/title.ts) once it knows what it shows.
  useEffect(() => {
    const fixed = route.name === 'season' ? `Season ${route.n}` : STATIC_TITLES[route.name]
    if (fixed) setTitle(fixed)
  }, [route])
  // CrashScreen says a newer version is ready, as in every app. Out of sight, this one takes it by itself.
  useNewVersion({ hidden: true })
  // The nav slides rather than wraps; keep the current section's tab in view.
  useEffect(() => {
    // Only sideways: scrollIntoView would also move the page.
    const nav = navRef.current
    const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !tab) return
    const left = tab.offsetLeft - nav.offsetLeft
    if (left < nav.scrollLeft) nav.scrollLeft = left
    else if (left + tab.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = left + tab.offsetWidth - nav.clientWidth
  }, [active])
  return (
    <div className={s.page}>
      <header className={s.masthead}>
        <div className={s.brandRow}>
          <span className={s.brandStack}>
            <a className={s.brand} href="#/" onClick={(e) => toTopIfHere(e, '#/')} aria-label={room === 'journal' ? undefined : `The Long Listen, ${ROOM_NAME[room]}`}>
              {/* The last word its own span: the stage look sets it in the italic (classic: nothing). */}
              The Long <span className={s.brandWord}>Listen</span>
            </a>
          </span>
          <span className={s.mastRight}>
            {/* Back to the work sounding (or paused, or left part-way), from any screen: shown only when there is one. */}
            <NowListening route={route} />
            {/* Stats: the room's listening looked back over (26 December 2026: an icon here, not a card on the Journal and the Notebook). */}
            <a className={`${s.iconLink} ${route.name === 'stats' ? s.iconOn : ''}`} href={href({ name: 'stats' })} aria-label="Stats" title="Stats"><ChartNoAxesColumn size={18} strokeWidth={1.6} /></a>
            {/* The dictionary: the words of the orchestra, kept in the app. */}
            <a className={`${s.iconLink} ${route.name === 'words' ? s.iconOn : ''}`} href={href({ name: 'words' })} aria-label="Words: the dictionary"><BookA size={18} strokeWidth={1.6} /></a>
            <a className={s.iconLink} href={GUIDE_URL} target="_blank" rel="noopener noreferrer" aria-label="User’s guide"><BookOpen size={18} strokeWidth={1.6} /></a>
            <a className={`${s.iconLink} ${route.name === 'settings' ? s.iconOn : ''}`} href={href({ name: 'settings' })} aria-label="Settings" title="Settings"><Settings2 size={18} strokeWidth={1.6} /></a>
          </span>
        </div>
        {/* A row of its own, the masthead's whole width: beside the controls (and the way back to the work playing) it wrapped. */}
        {/* Each room counts its own weeks from its own first (its own store, app/room.ts). */}
        <div className={s.weekRow}>
          <p className={s.weekLine}>{first && weekNumber ? <><span className={s.weekNumber}>{`Week ${weekNumber}`}</span><span className={s.weekSep}>{' · '}</span></> : ''}<span className={s.weekDates} title={week.label}>{weekShortLabel(week)}</span></p>
          <RoomSwitch />
        </div>
        {/* The listening view is one quiet screen: the sections step back, and
            its own link leads back to the programme. */}
        {route.name !== 'listen' && <nav ref={navRef} className={s.nav} aria-label="Sections">
          {NAV.map((n) => (
            <a key={n.label} href={href(n.route)} onClick={(e) => toTopIfHere(e, href(n.route))} className={`${s.navLink} ${active === n.route.name ? s.navActive : ''}`} aria-current={active === n.route.name ? 'page' : undefined}>
              {n.label}
            </a>
          ))}
        </nav>}
        <SyncBanner offline={!online} offlineNote="Everything here still reads. The curator, Spotify and Notion wait for a connection." />
        {settings.demo && <p className={s.demo}>Demo curator — canned programmes, for development only</p>}
      </header>
      {route.name !== 'listen' && route.name !== 'settings' && <LandedPrompt />}
      <main className={s.main} key={route.name === 'programme' ? route.id : route.name === 'listen' ? route.itemId : route.name === 'concert' ? route.id : route.name === 'season' ? `season-${route.n}` : route.name === 'before' ? `before-${route.key}` : route.name === 'composer' ? `composer-${route.composer}` : route.name === 'performer' ? `performer-${route.performer}` : route.name}>
        <Suspense fallback={null}>
        {route.name === 'week' && <WeekScreen />}
        {route.name === 'programme' && <ProgrammeScreen id={route.id} />}
        {route.name === 'listen' && <ListenModeScreen programmeId={route.programmeId} itemId={route.itemId} />}
        {route.name === 'journal' && <JournalScreen />}
        {route.name === 'library' && <LibraryScreen />}
        {route.name === 'threads' && <ThreadsScreen />}
        {route.name === 'notebook' && <NotebookScreen />}
        {route.name === 'settings' && <SettingsScreen />}
        {route.name === 'concerts' && <ConcertsScreen />}
        {route.name === 'concert' && <ConcertScreen id={route.id} />}
        {route.name === 'season' && <SeasonScreen n={route.n} />}
        {route.name === 'before' && <BeforeScreen goingKey={route.key} />}
        {route.name === 'composer' && <ComposerScreen composer={route.composer} />}
        {route.name === 'performer' && <PerformerScreen performer={route.performer} />}
        {route.name === 'words' && <WordsScreen />}
        {route.name === 'stats' && <StatsScreen />}
        </Suspense>
      </main>
    </div>
  )
}

/** The palette follows the room (styles/palette.css, `data-line`), and with it the browser's chrome colour. */
function paintRoom(room: Room): void {
  document.documentElement.dataset.line = room
}

export default function App({ repo, sideRepo, backRepo, curator }: { repo?: Repo; sideRepo?: Repo; backRepo?: Repo; curator?: CuratorClient }) {
  const [room, setRoom] = useState<Room>(() => { paintRoom(currentRoom()); return currentRoom() })
  // Into the other room: this one's place is kept, the other's found again (or its This week, the first
  // time), and the whole app is drawn afresh on that room's journey — nothing of this one goes with it.
  const switchRoom = useCallback((to: Room, opts: { here?: boolean } = {}) => {
    const from = currentRoom()
    if (to === from) return
    if (!opts.here) writeSessionJson(keyIn(from, PLACE_KEY), { hash: window.location.hash || '#/', y: Math.round(window.scrollY) })
    enterRoom(to)
    // Before the room draws: its palette (and the browser's chrome) is set as the services apply the theme.
    paintRoom(to)
    if (!opts.here) {
      const back = placeOf(to)
      history.replaceState(history.state, '', `${window.location.pathname}${window.location.search}${back?.hash ?? '#/'}`)
      arriving = back?.y ?? 0
    }
    setRoom(to)
  }, [])
  return (
    <ServicesProvider key={room} repo={repo} sideRepo={sideRepo} backRepo={backRepo} curator={curator} room={room} switchRoom={switchRoom}>
      <HeardWitness />
      <Shell />
    </ServicesProvider>
  )
}


