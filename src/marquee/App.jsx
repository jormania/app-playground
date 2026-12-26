import { isClosed } from '../shared/findings.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, ConfirmModal, ToastStack, useToastStack } from '../ds'
import { RefreshCw as RefreshIcon } from 'lucide-react'
import { Masthead } from '../city/Masthead.jsx'
import { Bar } from '../city/Bar.jsx'
import { KindRow, PlaceRow } from '../city/KindRow.jsx'
import { FilterLine } from '../city/Sheet.jsx'
import { Elsewhere } from '../city/DayHead.jsx'
import { Notice, useNotices } from '../city/Notice.jsx'
import { CardsIcon, KIND_ICON, PostersIcon, RowsIcon } from '../city/icons.jsx'
import { NothingOpen, useWide } from '../city/Wide.jsx'
import { useDays, weeksFrom } from '../city/useDays.js'
import { clearHandoff, takeHandoff } from '../city/handoff.js'
import { reveal } from '../city/Fold.jsx'
import { countByDay, dayKeyOf, findIn, publish, readLedger, sameEvent } from '../city/ledger.js'
import { setShared, useSharedSettings } from '../city/settings.js'
import { neighbours } from '../shared/useSwipePager'
import { createRequestQueue } from '../shared/requestQueue'
import { useFullscreenOnTap } from '../shared/useFullscreenOnTap'
import EventPage from './EventPage.jsx'
import FilterSheet from './FilterSheet.jsx'
import VenueList from './VenueList.jsx'
import VenueForm from './VenueForm.jsx'
import Changes from './Changes.jsx'
import Programme from './Programme.jsx'
import WeekStrip from './WeekStrip.jsx'
import KeepSheet from './KeepSheet.jsx'
import SettingsModal from './SettingsModal.jsx'
import FirstRunHint from './FirstRunHint.jsx'
import { sortVenues, scannable, togglePaused, searchVenues, isActive } from './venues.js'
import {
  toProductions, byDate, visibleProductions, searchProductions, dropStarted, productionId, domIdFor,
  changedKeyMap, TRIAGE, venueCategoryMap, categoryFor, categoriesInUse, venuesForCategory, hallsInUse, densityForDays, withContinuing, fitsWhen, WHEN,
  troubleByVenue, cacheByVenue, CATEGORY_LABEL,
} from './programme.js'
import { withPlanDays } from '../city/plans.js'
import { annotateSaved, buildFindingsIndex, EMPTY_INDEX, plansByDay } from './findings.js'
import { summarize, wasRead, changeSignature, undismissedChanges } from './changes.js'
import { runScan, loadLastScan, testSource, loadVenueHealth } from './scanClient.js'
import { handCheckNote, localDay } from './venueHealth.js'
import { mergeWatches } from './watch.js'
import { mergeHidden, rowFor } from './hidden.js'
import { getClient, loadTriage, saveTriage, loadToldHidden, saveToldHidden, loadPrefs, savePrefs, loadDismissedChanges, saveDismissedChanges, loadWatchlist, saveWatchlist, loadCache, saveCache } from './store.js'
import { FACET, FACETS, applyFacet, facetById, hidesFor } from './facets.js'
import { formatDay } from './format.js'
import { writeNotifyHidden, writeNotifyPrefs, writeNotifyVenues, registerPeriodicSync, previewFromQuery } from './notify.js'

const VIEWS = [
  { id: 'cards', label: 'Cards', Icon: CardsIcon },
  { id: 'compact', label: 'Compact', Icon: RowsIcon },
  { id: 'posters', label: 'Posters', Icon: PostersIcon },
]

/** Marquee.
 *
 *  Two screens: the programme (what's on, and what changed since you last looked)
 *  and the venues (what gets read). The programme is the default because the
 *  venues are a thing you set up once and the programme is the thing you check.
 */
const RefreshGlyph = ({ className }) => <RefreshIcon size={16} aria-hidden="true" className={className} />

/** One write per venue after every check, slowly: twenty at once spent what the relay lets through in ten
 *  seconds, and the next app opened was told to wait (2026-12-22). */
const bookkeeping = createRequestQueue({ burstCapacity: 3, refillIntervalMs: 900 })

export default function App() {
  const [client, setClient] = useState(() => getClient())
  const [tab, setTab] = useState('programme')
  // What came along from Radar-B or Wanderlist: a day, a kind, a search, one show (src/city/handoff.js).
  const [arrived] = useState(takeHandoff)
  const [goTo, setGoTo] = useState(arrived?.day ?? null)
  const [goToEvent, setGoToEvent] = useState(arrived?.event ?? null)
  useEffect(clearHandoff, [])
  const [kept] = useState(loadCache) // as last read, to open on

  const [venues, setVenues] = useState(kept.venues ?? [])
  // Distinct from `loading`: this stays false when a load FAILS, and that is
  // exactly what the notify mirror below keys on — see writeNotifyVenues.
  const [venuesLoaded, setVenuesLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const [scan, setScan] = useState(() => loadLastScan())
  const [scanning, setScanning] = useState(false)
  // The programme on screen is always the LAST check, not a live view. Editing a
  // venue (or pausing one) does not re-read anything, so a result — including a
  // failure notice — can outlive the reason it happened. This flag is what makes
  // the app say so instead of leaving you to wonder why the old error is still
  // there.
  const [scanStale, setScanStale] = useState(false)
  // Dismissing "What changed" hides those specific entries — persisted, so a
  // later check that finds nothing NEW doesn't resurface them. It reappears
  // only once a check produces an entry that isn't already in this set (see
  // visibleChanges below), not on every scan regardless of content.
  const [dismissedKeys, setDismissedKeys] = useState(() => loadDismissedChanges())

  const [triage, setTriageState] = useState(() => loadTriage())
  // Productions you asked to hear about if they come back (§9.63). Keyed by
  // productionId so a watch outlives the night that sold out — see store.js.
  const [watchlist, setWatchlistState] = useState(() => loadWatchlist())
  // A facet, not a level of the cascade: "sold out" and "watching" cut ACROSS
  // type/venue/hall rather than narrowing within them, so they get their own
  // control rather than a fourth row that would break the hierarchy's own rule.
  const [statusFilter, setStatusFilter] = useState(null)
  // The filter cascade: type (Theatre, Cinema, …) → venue → hall, each level
  // scoped by the ones above it and by nothing else. These three are the only
  // state it has; the path line, every chip's highlight and every count are
  // read straight off them, which is what stopped the rows and the label
  // above them disagreeing about what was actually filtered (§9.60, and
  // FilterCascade.jsx's own header for the three mechanisms that caused it).
  const [categoryFilter, setCategoryFilter] = useState(arrived?.kind ?? null)
  const [venueFilter, setVenueFilter] = useState(null)
  const [hallFilter, setHallFilter] = useState(null)
  const [whenFilter, setWhenFilter] = useState([])
  const [filterOpen, setFilterOpen] = useState(false)
  const [search, setSearch] = useState(arrived?.find ?? '')
  // The Venues tab has its own query rather than sharing the programme's.
  // Sharing looked tidier and behaved badly: a leftover "Tomcat" would carry
  // across on a tab switch and empty the venue list with no visible cause —
  // the same trap that made a "What changed" row scroll to a card the search
  // was hiding (§9.29's finding).
  const [venueSearch, setVenueSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [keeping, setKeeping] = useState(null)
  // The show whose page is open, and the order it was opened from, frozen for Previous and Next.
  const [openId, setOpenId] = useState(null)
  const [openOrder, setOpenOrder] = useState([])

  const [editing, setEditing] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [findingRows, setFindingRows] = useState(kept.findings ?? [])
  const findings = useMemo(() => (findingRows.length ? buildFindingsIndex(findingRows) : EMPTY_INDEX), [findingRows])
  const [findingsError, setFindingsError] = useState(null)
  const [prefs, setPrefs] = useState(() => loadPrefs())
  const { toasts, push: pushStack, dismiss: dismissToast } = useToastStack()
  // One line at a time: a new message replaces the last rather than stacking,
  // so the newest answer is always the one under your thumb. An Undo stays
  // longer — after a swipe the thumb is on the far side of the screen.
  const lastToast = useRef(null)
  const pushToast = useCallback((toast) => {
    if (lastToast.current) dismissToast(lastToast.current)
    const id = pushStack(toast)
    lastToast.current = id
    return id
  }, [pushStack, dismissToast])
  // A plain notice still up when a sheet opens would lie over the sheet's own buttons. One that
  // carries Undo stays: it is the only way back.
  const sheetOpen = Boolean(keeping || formOpen || removing || settingsOpen || filterOpen)
  useEffect(() => {
    if (!sheetOpen) return
    toasts.filter((x) => !x.actionLabel).forEach((x) => dismissToast(x.id))
    // Only what was up at the moment it opened: a message from the sheet itself is news.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen])

  // A watch is on this device at once and in Notion a moment later, one write at a time. One that didn't
  // get there is sent when the app next opens; one that couldn't be called off comes back, and says so.
  const watchWrites = useRef(Promise.resolve())
  /** What was watched or hidden here while Notion was being read: its answer is older than those. */
  const pressed = useRef(new Set())
  const tellNotion = useRef((c, list, id, entry, before) => {
    pressed.current.add(id)
    const venue = list.find((v) => v.name === (entry ?? before)?.venue && v.watching != null)
    if (c.mode !== 'live' || !venue) return
    const put = (value) => {
      const next = { ...loadWatchlist(), [id]: value }
      saveWatchlist(next)
      setWatchlistState(next)
    }
    watchWrites.current = watchWrites.current.then(() => c.setWatch(venue.id, id, entry)).then(
      () => { if (entry && loadWatchlist()[id]) put({ ...entry, synced: true }) },
      () => {
        if (entry || loadWatchlist()[id]) return
        put(before)
        pushToast({ message: `Couldn’t reach Notion, so “${before.title}” is still being watched.` })
      },
    )
  })

  // Hidden shows go the same way, in the same line, since both write to the venue's row. `changes` is
  // `{ [id]: title | null }`, all of one venue.
  const tellHidden = useRef((c, list, changes) => {
    const ids = Object.keys(changes)
    ids.forEach((id) => pressed.current.add(id))
    const row = rowFor(list, ids[0] ?? '')
    if (c.mode !== 'live' || !row) return
    watchWrites.current = watchWrites.current.then(() => c.setHidden(row.id, changes)).then(
      () => saveToldHidden([...loadToldHidden().filter((id) => !ids.includes(id)), ...ids.filter((id) => changes[id] !== null)]),
      () => {
        // One hidden is sent when the app next opens. One brought back that Notion still hides would be
        // hidden again by then, so it says so now.
        const back = ids.filter((id) => changes[id] === null && loadToldHidden().includes(id) && !loadTriage()[id])
        if (!back.length) return
        const next = { ...loadTriage(), ...Object.fromEntries(back.map((id) => [id, TRIAGE.IGNORED])) }
        saveTriage(next)
        setTriageState(next)
        pushToast({ message: 'Couldn’t reach Notion, so it is still hidden. Try again in a moment.' })
      },
    )
  })

  const load = useCallback(async (c) => {
    setLoading(true)
    setError(null)
    try {
      // What is on its way to Notion first, or the answer would be without it.
      await watchWrites.current
      pressed.current = new Set()
      const list = await c.listVenues()
      const since = pressed.current
      setVenues(list)
      saveCache({ venues: list })
      setVenuesLoaded(true)
      if (c.mode === 'live') {
        const here = loadWatchlist()
        const { list: watches, push } = mergeWatches(here, list)
        for (const id of since) { if (here[id]) watches[id] = here[id]; else delete watches[id] }
        saveWatchlist(watches)
        setWatchlistState(watches)
        push.filter((id) => !since.has(id)).forEach((id) => { tellNotion.current(c, list, id, watches[id]) })
        const hid = mergeHidden(loadTriage(), loadToldHidden(), list, since)
        saveTriage(hid.triage)
        saveToldHidden(hid.told)
        setTriageState(hid.triage)
        const titles = new Map(toProductions(loadLastScan()?.events).map((p) => [p.id, p.title]))
        const byRow = new Map()
        for (const id of hid.push) byRow.set(rowFor(list, id).id, { ...byRow.get(rowFor(list, id).id), [id]: titles.get(id) ?? '' })
        byRow.forEach((changes) => tellHidden.current(c, list, changes))
      }
    } catch (err) {
      setError(err?.message || 'Could not load your venues.')
    } finally {
      setLoading(false)
    }
  }, [])

  /** What Wanderlist already holds. Deliberately NOT fatal: if Findings can't be
   *  read (no access on the integration, a bad database id), Marquee still works
   *  — it just can't tell you what you already have, and says so quietly rather
   *  than blocking the programme. */
  const loadFindings = useCallback(async (c) => {
    try {
      const rows = await c.listFindings()
      setFindingRows(rows)
      saveCache({ findings: rows })
      setFindingsError(null)
    } catch (err) {
      // What was last read stays: a brief refusal must not offer what you have already kept.
      // Deliberately blunt: the same database is what keeping WRITES to, so a
      // read failure means saves will fail too. The old copy said only that
      // "already kept" was unknown, which let someone discover the real problem
      // by losing a save.
      setFindingsError(err?.message
        ? `Wanderlist’s Findings can’t be read: ${err.message} Until that’s fixed, keeping a night will fail too — check Settings → Notion.`
        : 'Wanderlist’s Findings can’t be read, so keeping a night will fail and Marquee can’t tell what you already have. Check Settings → Notion.')
    }
  }, [])

  useEffect(() => { load(client) }, [client, load])
  useEffect(() => { loadFindings(client) }, [client, loadFindings])
  // Back in front after a minute away: what was kept, hidden or watched elsewhere meanwhile, as the other
  // two apps do. The venues' own pages are read only by Check.
  useEffect(() => {
    let last = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60_000) return
      last = Date.now()
      load(client)
      loadFindings(client)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [client, load, loadFindings])

  // Theme. "system" clears the attribute entirely so the stylesheet's own
  // prefers-color-scheme block takes over — and keeps following the OS when it
  // changes, which a stored 'light'/'dark' never would. The <meta theme-color>
  // that tints browser chrome can't be driven from CSS, so it is set here too.
  useEffect(() => {
    const root = document.documentElement
    if (prefs.theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', prefs.theme)

    const dark = prefs.theme === 'dark'
      || (prefs.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141017' : '#fbf9fc')
  }, [prefs.theme])

  // Follow the OS while on "system": without this the chrome tint goes stale the
  // moment the device flips at sunset.
  useEffect(() => {
    if (prefs.theme !== 'system') return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mq.matches ? '#141017' : '#fbf9fc')
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [prefs.theme])

  useEffect(() => { savePrefs(prefs) }, [prefs])

  // Prefs reach the worker unconditionally — not gated on notifyEnabled,
  // because a toggle flipped OFF has to stop a background wake that started
  // before this session opened.
  useEffect(() => { writeNotifyPrefs(prefs) }, [prefs])

  // The venue list, by contrast, is written only once a read has actually
  // succeeded. `venues` is `[]` on first render and stays `[]` if Notion
  // can't be reached, and mirroring that empty list would make the worker's
  // own "nothing to scan" guard a silent no-op until the app was next opened
  // successfully — invisible, for a feature that only matters while the app
  // is closed. See notify.js's writeNotifyVenues.
  useEffect(() => {
    if (venuesLoaded) writeNotifyVenues(venues)
  }, [venues, venuesLoaded])
  useEffect(() => { writeNotifyHidden(triage) }, [triage])

  // Resume periodic sync on load if it was already granted — permission and a
  // service-worker registration both survive a reload, but the actual
  // registration call does not; without this, notifications silently stop the
  // next time the tab is closed and reopened even though Settings still shows
  // them as on.
  useEffect(() => {
    if (prefs.notifyEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      registerPeriodicSync()
    }
    // Preview hook: ?notify=preview fires one sample notification immediately,
    // for checking the format without waiting for a real background check.
    previewFromQuery()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onProgramme = tab === 'programme'

  const sorted = useMemo(() => sortVenues(venues), [venues])
  // What the Venues tab actually lists. `sorted` stays the full set — the
  // footnote below it counts your whole setup, not the current view.
  const visibleVenues = useMemo(() => searchVenues(sorted, venueSearch), [sorted, venueSearch])
  // Sorted, so the filter chips read in the same order as the Venues tab.
  const active = useMemo(() => sortVenues(scannable(venues)), [venues])

  // Part of the memo's key so a page left open past midnight drops the
  // evening's showings at its next render, not only at the next check.
  const dayKey = new Date().toDateString()
  const productions = useMemo(
    () => annotateSaved(
      toProductions(dropStarted(scan?.events ?? [], { keep: prefs.keepToday })),
      findings,
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dayKey re-keys the memo; dropStarted reads the clock itself
    [scan, prefs.keepToday, findings, dayKey],
  )

  // name → category, built once from the active venue list rather than every
  // production carrying its own copy of something that lives on the venue row.
  const venueCategory = useMemo(() => venueCategoryMap(active), [active])
  // Only the categories something is actually watching — never a fixed list of
  // six chips regardless of what's active, and never reshuffled by how many
  // venues are in each. `productions` is unioned in so an interdisciplinary
  // venue (ARCUB) surfaces every category its CURRENT programme actually
  // spans, not only the one its venue row defaults to.
  const categories = useMemo(() => categoriesInUse(active, productions), [active, productions])

  // The cascade narrows ONE pool, one level at a time, and every level's
  // options and counts come from the array its own parent handed down. That
  // is the rule "a level is scoped by its parents and by nothing else" as
  // actual code rather than as a promise: `byType` cannot list a venue the
  // type excludes, and a count cannot disagree with the list beside it,
  // because they are the same array.
  //
  // What "What changed" already said about this scan, keyed for a card to look
  // itself up in — so scrolling the programme shows you what's new in place,
  // not only in the strip at the top.
  const changedKeys = useMemo(() => changedKeyMap(scan?.changes), [scan])

  // `pool` is everything the Settings toggles and triage leave standing,
  // with none of the three cascade filters applied — a level that counted
  // its own filter would only ever report the number already on screen.
  //
  // Settings' three "hide this" preferences apply here, minus whatever the
  // active facet lifts: a standing preference and the press you just made are
  // the same person disagreeing with themselves, and the press wins. Kept has
  // to show kept runs even with "hide what I've kept" on, or the button does
  // nothing at all — see facets.js for which facet lifts what, and why only
  // Ignored ever brings ignored shows back.
  const pool = useMemo(() => visibleProductions(productions, {
    triage,
    venueCategory,
    ...hidesFor(statusFilter, prefs),
    hideKept: false,
  }), [productions, triage, venueCategory, prefs, statusFilter])

  // A run whose every night is in Wanderlist has been decided on: it is folded under a line of its own,
  // and every number counts only what hasn't. Not in a search, nor under a filter that asks for it.
  const foldKept = !search.trim() && hidesFor(statusFilter, { hideKept: true }).hideKept
  const isFolded = useCallback((p) => foldKept && Boolean(p.savedAll), [foldKept])

  const byType = useMemo(
    () => (categoryFilter ? pool.filter((p) => categoryFor(p, venueCategory) === categoryFilter) : pool),
    [pool, categoryFilter, venueCategory],
  )
  // The venues this type actually contains — never "all of them once a venue
  // is picked", which is what put three cinemas under a Theatre label.
  const venuesInScope = useMemo(
    () => venuesForCategory(active, pool, categoryFilter, venueCategory),
    [active, pool, categoryFilter, venueCategory],
  )
  // A venue filter is only honoured while the type above it still contains
  // that venue — the same defensive re-derivation `activeHallFilter` has
  // always done, so a re-scan that empties a venue can't leave the programme
  // filtered by something the rows no longer offer.
  const activeVenueFilter = venueFilter && venuesInScope.some((v) => v.name === venueFilter)
    ? venueFilter
    : null

  const byVenue = useMemo(
    () => (activeVenueFilter ? byType.filter((p) => p.venue === activeVenueFilter) : byType),
    [byType, activeVenueFilter],
  )
  // Computed BEFORE any hall filter is applied — otherwise picking a hall
  // would immediately erase every other hall from the options meant to let
  // you switch between them. A venue with one hall (or none named) yields an
  // empty list and the level doesn't render.
  const hallOptions = useMemo(
    () => (activeVenueFilter ? hallsInUse(byVenue, activeVenueFilter) : []),
    [byVenue, activeVenueFilter],
  )
  const activeHallFilter = hallFilter && hallOptions.includes(hallFilter) ? hallFilter : null

  // Folded away, or not what the search is after: not in any of the numbers below.
  const sought = useMemo(() => (search.trim() ? new Set(searchProductions(pool, search).map((p) => p.id)) : null), [pool, search])
  const isAside = useCallback((p) => isFolded(p) || Boolean(sought && !sought.has(p.id)), [isFolded, sought])

  // How many productions sit behind each option, at that option's OWN level
  // of the cascade — the type counts over the whole pool, the venue counts
  // within the chosen type, the hall counts within the chosen venue. Counted
  // this way a number never moves because of something picked BELOW it,
  // which is what makes them usable for orientation rather than just decoration.
  const typeCounts = useMemo(() => {
    const counts = new Map()
    for (const p of pool) {
      if (isAside(p)) continue
      const category = categoryFor(p, venueCategory)
      if (category) counts.set(category, (counts.get(category) ?? 0) + 1)
    }
    return counts
  }, [pool, venueCategory, isAside])
  const venueCounts = useMemo(() => {
    const counts = new Map()
    for (const p of byType) if (!isAside(p)) counts.set(p.venue, (counts.get(p.venue) ?? 0) + 1)
    return counts
  }, [byType, isAside])
  const hallCounts = useMemo(() => {
    const counts = new Map()
    for (const p of byVenue) if (p.hall && !isAside(p)) counts.set(p.hall, (counts.get(p.hall) ?? 0) + 1)
    return counts
  }, [byVenue, isAside])

  const whenScope = useMemo(
    () => (activeHallFilter ? byVenue.filter((p) => p.hall === activeHallFilter) : byVenue),
    [byVenue, activeHallFilter],
  )
  const whenCounts = useMemo(() => Object.fromEntries(Object.keys(WHEN).map((w) => [w, whenScope.filter((p) => !isFolded(p) && fitsWhen(p, w)).length])), [whenScope, isFolded])

  // The same filtered set feeds both the day list and the week strip below —
  // computed once so the two never disagree about what's currently visible.
  const searched = useMemo(() => searchProductions(
    whenScope.filter((p) => whenFilter.every((w) => fitsWhen(p, w))),
    search,
  ), [whenScope, whenFilter, search])

  // The status facet, applied last: it narrows whatever the cascade and the
  // search already chose rather than taking part in either. The preferences
  // are already settled in `pool` above, so this only has to ask the facet's
  // own question — hence `prefs: {}` here, and `applyFacet`'s full form for
  // the chip counts below.
  const visibleProductionsFlat = useMemo(
    () => applyFacet(searched, statusFilter, { prefs: { showIgnored: true }, triage, watchlist, changedKeys }),
    [searched, statusFilter, triage, watchlist, changedKeys],
  )

  // The days ahead in whole weeks, up to the last one with something on it.
  const strip = useMemo(
    () => weeksFrom(dayKeyOf(new Date()), visibleProductionsFlat.reduce((last, p) => (p.lastDate > last ? p.lastDate : last), '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dayKey moves the first day on at midnight
    [visibleProductionsFlat, dayKey],
  )
  const listed = useMemo(() => withContinuing(byDate(visibleProductionsFlat), visibleProductionsFlat, strip), [visibleProductionsFlat, strip])
  const weekDensity = useMemo(() => densityForDays(visibleProductionsFlat, strip, isFolded), [visibleProductionsFlat, strip, isFolded])
  const left = useMemo(() => visibleProductionsFlat.filter((p) => !isFolded(p)).length, [visibleProductionsFlat, isFolded])

  // ── What the other two apps know, and what this one tells them ──────────
  const demo = client.mode === 'demo'
  const plans = useMemo(() => plansByDay(findingRows), [findingRows])
  // A day with only a plan is in the list too, unless you are looking for something or at one venue.
  const planDays = listed.length > 0 && !search.trim() && !statusFilter && !activeVenueFilter && !whenFilter.length
  const days = useMemo(
    () => (planDays ? withPlanDays(listed, strip, plans, (d) => d.date, (date) => ({ date, productions: [] })) : listed),
    [planDays, listed, strip, plans],
  )
  const plansOn = useCallback((day) => plans.get(day) ?? [], [plans])
  const radar = useMemo(() => readLedger('radar', { demo }), [demo])
  const radarByDay = useMemo(() => countByDay(categoryFilter ? radar.filter((i) => i.kind === categoryFilter) : radar), [radar, categoryFilter])
  useEffect(() => {
    if (!scan) return
    publish('marquee', productions.filter((p) => triage[p.id] !== TRIAGE.IGNORED).map((p) => ({
      id: p.id, title: p.title, venue: p.venue, dates: p.showings.map((s) => s.date), time: p.showings[0]?.time ?? null,
      kind: categoryFor(p, venueCategory), soldOut: p.allSoldOut, kept: Boolean(p.savedAll), image: p.image ?? null, byDay: Boolean(p.productionKey),
    })), { demo })
  }, [scan, productions, triage, venueCategory, demo])

  const shownDays = useDays({ on: onProgramme && days.length > 0, changed: days })
  const pickDay = (date) => { if (onProgramme) shownDays.go(date); else { setTab('programme'); setGoTo(date) } }
  useEffect(() => {
    if (!goTo || !onProgramme || !days.length) return
    shownDays.go(goTo, { instant: true })
    setGoTo(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the list has been drawn
  }, [goTo, onProgramme, days])
  useSharedSettings('marquee', () => setPrefs(loadPrefs()))
  useFullscreenOnTap(prefs.fullscreen === true)
  const today = dayKeyOf(new Date())
  const context = { day: shownDays.active && shownDays.active > today ? shownDays.active : null, kind: categoryFilter }

  // ── A show's own page ───────────────────────────────────────────────────
  const opened = useMemo(() => productions.find((p) => p.id === openId) ?? null, [productions, openId])
  const wide = useWide()
  const kindOf = useCallback((p) => categoryFor(p, venueCategory), [venueCategory])
  const openShow = (production) => {
    // From a fold you go on through what is folded, and from the list through the list.
    const alike = days.flatMap((d) => [...d.productions, ...(d.also ?? [])]).filter((p) => isFolded(p) === isFolded(production))
    setOpenOrder([...new Set(alike.map((p) => p.id))])
    setOpenId(production.id)
  }
  useEffect(() => {
    if (!goToEvent || !productions.length) return
    const there = productions.find((p) => p.id === goToEvent)
    if (there) openShow(there)
    setGoToEvent(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the programme has it
  }, [goToEvent, productions])
  const pager = useMemo(() => {
    if (!opened) return null
    const byId = new Map(productions.map((p) => [p.id, p]))
    const n = neighbours(openOrder, opened.id, (id) => byId.has(id))
    return n.count < 2 || !n.position ? null : { prev: byId.get(n.prevId) ?? null, next: byId.get(n.nextId) ?? null, position: n.position, count: n.count }
  }, [opened, openOrder, productions])

  /** Changing the type drops a venue the new type doesn't contain, and keeps
   *  one it does. That second half is what makes an interdisciplinary venue
   *  browsable without a mode of its own: ARCUB is in both Theatre and
   *  Concert, so flipping between them leaves you standing at ARCUB, looking
   *  at its plays and then its concerts. A cinema isn't in Theatre, so
   *  picking Theatre while on one steps you back out to the type's own
   *  venues rather than showing an empty programme under a venue the row no
   *  longer offers. Nothing here ever clears the level ABOVE it. */
  const handleTypeFilter = (category) => {
    setCategoryFilter(category)
    const stillInScope = venueFilter
      && venuesForCategory(active, pool, category, venueCategory).some((v) => v.name === venueFilter)
    if (!stillInScope) {
      setVenueFilter(null)
      setHallFilter(null)
    }
  }
  /** A hall belongs to one venue, so it never survives a venue change. */
  const handleVenueFilter = (venue) => {
    setVenueFilter(venue)
    setHallFilter(null)
  }
  const resetFilters = () => {
    setCategoryFilter(null)
    setVenueFilter(null)
    setHallFilter(null)
    // The crumb says "Clear all filters" and the status facet is a filter. It
    // survived this, so pressing Everything on a Sold-out view cleared the
    // chain and left you looking at the same short list.
    setStatusFilter(null)
    setWhenFilter([])
  }

  /** The three levels, top to leaf, exactly as the cascade draws them: each
   *  one's options already scoped by its parents, each one's `focus` (what
   *  its own crumb in the path line does) dropping only the levels BELOW it. */
  const filterLevels = useMemo(() => [
    {
      id: 'type',
      label: 'What kind',
      value: categoryFilter,
      valueLabel: categoryFilter ? CATEGORY_LABEL[categoryFilter] ?? categoryFilter : null,
      options: categories.map((c) => ({
        key: c,
        label: CATEGORY_LABEL[c] ?? c,
        icon: KIND_ICON[c],
        count: typeCounts.get(c) ?? 0,
      })),
      allCount: pool.filter((p) => !isAside(p)).length,
      onChange: handleTypeFilter,
      focus: () => { setVenueFilter(null); setHallFilter(null) },
    },
    {
      id: 'venue',
      label: 'Where',
      value: activeVenueFilter,
      options: venuesInScope.map((v) => ({ key: v.name, label: v.name, count: venueCounts.get(v.name) ?? 0 })),
      allCount: byType.filter((p) => !isAside(p)).length,
      // Worth showing at ONE option where the other levels aren't: stepping
      // into that single venue is what reveals the hall level under it, so
      // hiding the row would leave a level reachable only by a filter you
      // can't see.
      minOptions: 1,
      onChange: handleVenueFilter,
      focus: () => setHallFilter(null),
    },
    {
      id: 'hall',
      label: 'Hall',
      value: activeHallFilter,
      options: hallOptions.map((h) => ({ key: h, label: h, count: hallCounts.get(h) ?? 0 })),
      allCount: byVenue.filter((p) => !isAside(p)).length,
      onChange: setHallFilter,
    },
  // handleTypeFilter/handleVenueFilter are re-created every render by design
  // (they close over the current filters); the level list only has to be
  // stable across renders where nothing it DISPLAYS changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [categories, typeCounts, venuesInScope, venueCounts, hallOptions, hallCounts,
    categoryFilter, activeVenueFilter, activeHallFilter, pool, byType, byVenue, isAside])

  /** Watch a sold-out production, or stop watching it. Stored by
   *  productionId, with enough of the production to render a row once it has
   *  dropped out of the programme entirely — which is exactly when a watch
   *  starts earning its keep (store.js). `forget` comes from the Watching
   *  list's own "Stop watching", where there is no production left to pass. */
  const handleWatch = (production, { forget = false } = {}) => {
    const id = production?.id
    if (!id) return
    const before = watchlist[id]
    const entry = forget || before ? null : {
      title: production.title,
      venue: production.venue,
      watchedAt: new Date().toISOString(),
      // The night you couldn't get into — worth keeping so the Watching
      // list can say what you missed rather than just naming the show.
      missedDate: production.showings?.[0]?.date ?? null,
    }
    restoreWatch(id, entry, before)
    if (!forget && !before) {
      pushToast({
        message: `Watching “${production.title}” — you’ll see it here if it comes back.`,
        actionLabel: 'Undo',
        onAction: () => restoreWatch(id, null, entry),
      })
    } else if (before) {
      pushToast({
        message: `Stopped watching “${before.title}”.`,
        actionLabel: 'Undo',
        onAction: () => restoreWatch(id, before, null),
      })
    }
  }

  /** Put one watch as it should be, here and in Notion: `entry` null calls it off. Also the Undo of either. */
  function restoreWatch(id, entry, before) {
    const { synced: _, ...fresh } = entry ?? {}
    setWatchlistState((current) => {
      const next = { ...current }
      if (entry) next[id] = fresh
      else delete next[id]
      saveWatchlist(next)
      return next
    })
    tellNotion.current(client, venues, id, entry ? fresh : null, before)
  }

  /** Watched productions with nothing currently listed anywhere in this scan
   *  — the half of a watchlist no programme filter can show.
   *
   *  Whether it is LISTED is asked of the whole scan (a production hidden by
   *  the current type/venue filter is still listed, and saying "nothing listed
   *  yet" about it would be a lie the filter caused); whether it is SHOWN here
   *  obeys the same scope as everything else on screen, so browsing one venue
   *  doesn't surface a row from another. */
  const awaited = useMemo(() => {
    const onNow = new Set(productions.map((p) => p.id))
    const inScope = (entry) => {
      if (activeVenueFilter) return entry.venue === activeVenueFilter
      if (categoryFilter) {
        const category = venueCategory.get(entry.venue)
        // A venue since removed has no category to test. Show it rather than
        // hide it: an unreachable row is a watch you can never call off.
        return category == null || category === categoryFilter
      }
      return true
    }
    const rows = Object.entries(watchlist)
      .filter(([id]) => !onNow.has(id))
      .map(([id, entry]) => ({ id, ...entry }))
      .filter(inScope)
      .sort((a, b) => String(a.title).localeCompare(String(b.title), 'ro'))
    // Searching narrows this list too — `searchProductions` only reads title
    // and venue, which is exactly what a watchlist row carries.
    return searchProductions(rows, search)
  }, [watchlist, productions, activeVenueFilter, categoryFilter, venueCategory, search])

  // The same scope every facet is counted against: where the cascade and the
  // search have you, with NONE of the "hide this" preferences applied —
  // `applyFacet` puts back the ones that facet doesn't lift. So each chip's
  // number is exactly what pressing it would show, rather than a number that
  // changes the moment you press the thing it labels.
  const facetScope = useMemo(() => searchProductions(visibleProductions(productions, {
    triage,
    venueCategory,
    hideIgnored: false,
    hideSoldOut: false,
    hideKept: false,
    category: categoryFilter,
    venue: activeVenueFilter,
    hall: activeHallFilter,
  }), search), [productions, triage, venueCategory, categoryFilter, activeVenueFilter, activeHallFilter, search])

  const facetCounts = useMemo(() => {
    const ctx = { prefs: { ...prefs, hideKept: !search.trim() }, triage, watchlist, changedKeys }
    const counts = new Map(FACETS.map((f) => [f.id, applyFacet(facetScope, f, ctx).length]))
    // The one number that isn't just a filtered length: what you're watching
    // includes the shows with no date anywhere, which are the whole reason the
    // watchlist exists and are listed above the programme rather than in it.
    counts.set(FACET.WATCHING, (counts.get(FACET.WATCHING) ?? 0) + awaited.length)
    return counts
  }, [facetScope, prefs, triage, watchlist, changedKeys, awaited, search])

  // Which venues the last check couldn't read, so the Venues tab can mark
  // them — the question Settings' old "Venue health" list was there to
  // answer, moved to the screen that already lists every venue.
  const venueTrouble = useMemo(() => troubleByVenue(scan?.venues), [scan])

  // And what that same check did with each venue's detail cache — the
  // counterpart question to "could it be read at all", on the same screen.
  const venueCache = useMemo(() => cacheByVenue(scan?.venues), [scan])

  // The last check's full per-venue result, for the row's verdict and the
  // stale-programme line (§9.98). Keyed by name, like the two maps above.
  const scanByVenue = useMemo(() => new Map((scan?.venues ?? []).map((v) => [v.venue, v])), [scan])

  // Each venue's recent check history from the server (§9.98). Context only:
  // loaded once venues are in and again after a check, and an empty map when
  // the endpoint is unavailable (demo, offline) — the rows then say what
  // Notion alone can say.
  const [venueHistory, setVenueHistory] = useState({})
  const venueUrlsKey = venues.map((v) => v.url).filter(Boolean).sort().join('\n')
  useEffect(() => {
    if (client.mode === 'demo' || !venueUrlsKey) return undefined
    let live = true
    loadVenueHealth(venueUrlsKey.split('\n')).then((h) => { if (live) setVenueHistory(h) })
    return () => { live = false }
  }, [client.mode, venueUrlsKey, scan?.scannedAt])

  // See changes.js's undismissedChanges for what this filters and why.
  const visibleChanges = useMemo(() => undismissedChanges(scan?.changes, dismissedKeys).filter((c) => triage[c.production] !== TRIAGE.IGNORED), [scan, dismissedKeys, triage])
  // Distinct from "this scan found nothing new" (scan.changes itself empty,
  // which Changes.jsx already renders its own message for) — this is "there
  // WAS something, and all of it is already dismissed", the case that used to
  // reset on every scan regardless of whether anything had actually changed.
  const changesDismissed = Boolean(scan?.changes?.length) && visibleChanges.length === 0

  const handleDismissChanges = () => {
    const signatures = visibleChanges.map(changeSignature)
    const before = dismissedKeys
    setDismissedKeys((current) => {
      const next = Array.from(new Set([...current, ...signatures]))
      saveDismissedChanges(next)
      return next
    })
    pushToast({
      message: `Put away ${signatures.length} change${signatures.length === 1 ? '' : 's'} — they won’t come back for this scan.`,
      actionLabel: 'Undo',
      onAction: () => { setDismissedKeys(before); saveDismissedChanges(before) },
    })
  }

  const counts = useMemo(() => ({
    soldOut: productions.filter((p) => p.allSoldOut).length,
    ignored: productions.filter((p) => triage[p.id] === TRIAGE.IGNORED).length,
  }), [productions, triage])

  function setTriage({ id, title }, state) {
    tellHidden.current(client, venues, { [id]: state ? title : null })
    setTriageState((current) => {
      const next = { ...current }
      if (state) next[id] = state
      else delete next[id]
      saveTriage(next)
      return next
    })
  }

  // Ignoring hides a whole production from the programme, so it says so — and
  // offers the way back, since the row it came from has just disappeared.
  function handleIgnore(production) {
    const was = triage[production.id] ?? null
    const ignoring = was !== TRIAGE.IGNORED
    setTriage(production, ignoring ? TRIAGE.IGNORED : null)
    if (ignoring) setOpenId(null)
    pushToast({
      message: ignoring
        ? `Hidden: “${production.title}”.`
        : `“${production.title}” is back in the programme.`,
      actionLabel: 'Undo',
      onAction: () => setTriage(production, was),
    })
  }

  async function withBusy(id, fn) {
    setBusyId(id)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(err?.message || 'That didn’t work.')
    } finally {
      setBusyId(null)
    }
  }

  const handleScan = async () => {
    setScanning(true)
    setError(null)
    try {
      const result = await runScan(venues, { watching: Object.keys(watchlist) })
      if (result.nothingToScan) {
        setError('Every venue is paused, so there was nothing to read.')
        return
      }
      setScan(result)
      setScanStale(false)
      setTab('programme')
      {
        const read = result.venues.filter(wasRead).length
        const failed = result.venues.length - read
        const shows = dropStarted(result.events ?? [], { keep: prefs.keepToday }).length
        pushToast({
          message: `Checked ${read} venue${read === 1 ? '' : 's'} — ${shows} showing${shows === 1 ? '' : 's'}`
            + (failed ? `, ${failed} couldn’t be read (see Venues).` : '.'),
          tone: failed ? 'neutral' : 'success',
        })
      }
      // Write each venue's outcome back to its Notion row, so Settings can show
      // when it was last read without a fresh scan. Best-effort: a failed
      // bookkeeping write must not look like a failed scan.
      for (const venueResult of result.venues) {
        if (!venueResult.venueId) continue
        try {
          const saved = await bookkeeping(() => client.recordScan(venueResult.venueId, {
            // Only a read moves Last Checked (§9.98); a failure is dated
            // inside Last Result by `summarize` instead.
            checkedAt: wasRead(venueResult) ? venueResult.checkedAt : null,
            result: summarize(venueResult),
          }))
          setVenues((list) => list.map((v) => (v.id === saved.id ? saved : v)))
        } catch { /* bookkeeping only */ }
      }
    } catch (err) {
      setError(err?.message || 'The scan failed.')
    } finally {
      setScanning(false)
    }
  }

  const handleSave = async (venue) => {
    const saved = venue.id ? await client.updateVenue(venue) : await client.addVenue(venue)
    setVenues((list) => (venue.id ? list.map((v) => (v.id === saved.id ? saved : v)) : [...list, saved]))
    if (scan) setScanStale(true)
    pushToast({ message: venue.id ? `Saved ${saved.name}.` : `Added ${saved.name} — it’s read on the next check.`, tone: 'success' })
  }

  const handleTogglePause = (venue) =>
    withBusy(venue.id, async () => {
      const next = togglePaused(venue)
      const saved = await client.setStatus(venue.id, next.status)
      setVenues((list) => list.map((v) => (v.id === saved.id ? saved : v)))
      if (scan) setScanStale(true)
      const paused = !isActive(saved)
      pushToast({
        message: paused ? `Paused ${venue.name} — skipped on each check.` : `Resumed ${venue.name} — read on the next check.`,
        actionLabel: 'Undo',
        onAction: () => withBusy(venue.id, async () => {
          const back = await client.setStatus(venue.id, isActive(venue) ? 'active' : 'paused')
          setVenues((list) => list.map((v) => (v.id === back.id ? back : v)))
        }),
      })
    })

  // A paused venue someone looked at by hand: dated in its Last Result, which
  // nothing else writes while it is paused. Status and Last Checked are left
  // alone — the venue was not read by Marquee.
  const handleHandCheck = (venue) =>
    withBusy(venue.id, async () => {
      const saved = await client.recordScan(venue.id, { checkedAt: null, result: handCheckNote(localDay()) })
      setVenues((list) => list.map((v) => (v.id === saved.id ? saved : v)))
      pushToast({ message: `Noted: you checked ${venue.name} by hand today.` })
    })

  const handleRemove = () =>
    withBusy(removing.id, async () => {
      const gone = removing
      await client.removeVenue(gone.id)
      setVenues((list) => list.filter((v) => v.id !== gone.id))
      setRemoving(null)
      if (scan) setScanStale(true)
      pushToast({
        message: `Removed ${gone.name}.`,
        actionLabel: 'Undo',
        onAction: () => withBusy(gone.id, async () => {
          const back = await client.restoreVenue(gone.id)
          setVenues((list) => (list.some((v) => v.id === back.id) ? list : [...list, back]))
          if (scan) setScanStale(true)
          pushToast({ message: `${back.name} is back.`, tone: 'success' })
        }),
      })
    })

  const handleKeep = async (draft) => {
    const saved = await client.saveToWanderlist(draft)
    // Re-read rather than patching the index by hand: whatever Notion actually
    // stored is what the next dedupe check has to match against.
    await loadFindings(client)
    // The only write this app makes, and until now there was no way back from
    // inside it short of finding the row in Wanderlist itself. Same undo shape
    // Radar-B's own dismissal toast uses: archive the page just created, which
    // Notion's trash can still recover even after the toast itself is gone.
    pushToast({
      message: `Kept in Wanderlist: “${draft.name}”.`,
      tone: 'success',
      actionLabel: 'Undo',
      onAction: async () => {
        try {
          await client.unsaveFromWanderlist(saved.id)
          await loadFindings(client)
          pushToast({ message: `Took “${draft.name}” back out of Wanderlist.` })
        } catch {
          pushToast({ message: 'Could not undo — the row is still in Wanderlist.', tone: 'danger' })
        }
      },
    })
  }

  const keepVenue = keeping ? venues.find((v) => v.name === keeping.showing.venue) ?? null : null

  /** A "What changed" row is a claim about one production; clicking it should
   *  land you on that production, not just announce that it exists. Clears the
   *  venue filter first (a change can point at a production the current filter
   *  is hiding) and defers the scroll past that re-render before measuring the
   *  DOM — against last frame's layout, scrollIntoView would undershoot.
   *
   *  A deferred `setTimeout` rather than `requestAnimationFrame`: rAF is paused
   *  whenever the tab isn't in the foreground compositing frames, so a click
   *  right before switching away would silently never scroll. A macrotask still
   *  runs in the background (browsers throttle it, they don't stop it), and one
   *  tick is already enough for React to have committed the DOM by the time it
   *  fires. If the target is hidden for some other reason (ignored, sold-out
   *  with hideSoldOut on) this quietly does nothing rather than fighting those
   *  preferences too. */
  const handleOpenChange = (change) => {
    resetFilters()
    // The search narrows the programme exactly as the filters do, so a change
    // row pointing at something the current query excludes would scroll to a
    // card that isn't rendered — and quietly do nothing at all.
    setSearch('')
    // `production` is what the snapshot recorded for this showing (changes.js's
    // `toSnapshot`), and it already accounts for an adapter-supplied
    // productionKey — re-deriving from venue+title alone would miss the card
    // at a venue whose titles aren't identities (§9.70). Older snapshots
    // predate the field, hence the fallback.
    const id = domIdFor(change.production || productionId({ venue: change.venue, title: change.title }))
    setTimeout(() => {
      const el = document.getElementById(id)
      if (!el) return
      reveal(el)
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.remove('prod--flash')
      void el.offsetWidth // restart the animation even if this row was just flashed
      el.classList.add('prod--flash')
      el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    }, 0)
  }

  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches))
  const view = prefs.viewMode === 'posters' ? 'posters' : prefs.compactList ? 'compact' : 'cards'
  const setView = (v) => {
    // Compact or not is one choice for the three apps; posters are this one's own.
    if (v !== 'posters') setShared('compact', v === 'compact')
    setPrefs((p) => ({ ...p, viewMode: v === 'posters' ? 'posters' : 'list', compactList: v === 'posters' ? p.compactList : v === 'compact' }))
  }
  const beside = wide && onProgramme && Boolean(scan)
  const notices = useNotices('marquee', scan?.scannedAt ?? 'none')
  // Under a chosen kind, the venues that have some of it, fullest first. Not without a kind, and not when
  // there is only one (§9.112). The funnel has the same choice, whole, whatever is chosen.
  const places = categoryFilter
    ? venuesInScope.map((v) => ({ name: v.name, count: venueCounts.get(v.name) ?? 0 }))
      .filter((v) => v.count > 0 || v.name === activeVenueFilter)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ro'))
    : []
  const placesShown = places.length > 1
  // The kind and its venue are on their own rows, in sight, so the funnel counts only what is behind it.
  const narrowedBy = [placesShown ? null : activeVenueFilter, activeHallFilter, ...whenFilter.map((w) => WHEN[w]), statusFilter ? facetById(statusFilter)?.label : null].filter(Boolean)
  const clearNarrowed = () => { if (!placesShown) setVenueFilter(null); setHallFilter(null); setWhenFilter([]); setStatusFilter(null) }
  const words = onProgramme ? search : venueSearch
  const found = onProgramme && search.trim()
    ? { radar: findIn(radar, search).length, wanderlist: findIn(findingRows.filter((r) => !isClosed(r)).map((r) => ({ title: r.name, venue: r.place, dates: [] })), search).length }
    : {}

  return (
    <div className={`app ct-page${beside ? ' ct-two' : ''}`}>
      <header>
        <Masthead here="marquee" name="Marquee" onTop={shownDays.top} context={context}
          status={demo
            ? 'demo mode'
            : scan?.scannedAt
              ? `checked ${formatDay(scan.scannedAt, { relative: true })}`
              : `${active.length} venue${active.length === 1 ? '' : 's'} watched`}
          // The one action the app exists for says what it does (feedback pass, 2026-12-21).
          action={{
            label: scanning ? 'Checking venues…' : 'Check venues', short: scanning ? 'Reading' : 'Check', busy: scanning,
            Icon: RefreshGlyph, onClick: handleScan, disabled: scanning || active.length === 0,
            title: active.length === 0 ? 'Every venue is paused — nothing to check' : 'Read every active venue’s programme now',
          }}
          // On both tabs, searching whatever the tab in front shows; each keeps its own words.
          search={{
            value: words, onChange: onProgramme ? setSearch : setVenueSearch, open: searchOpen, onOpen: setSearchOpen,
            placeholder: onProgramme ? 'title or venue…' : 'name, area or address…',
            label: onProgramme ? 'Search the programme by title or venue' : 'Search your venues by name, area or address',
            note: <Elsewhere counts={found} context={{ ...context, find: search }} />,
          }}
          filterCount={narrowedBy.length} onFilter={() => { setTab('programme'); setFilterOpen(true) }}
          dark={dark} onTheme={() => { const theme = dark ? 'light' : 'dark'; setShared('theme', theme); setPrefs((p) => ({ ...p, theme })) }}
          guide="/marquee-guide.html" onSettings={() => setSettingsOpen(true)}
        />
      </header>
      <Bar label="Views" onTop={shownDays.top}
        tabs={[{ id: 'programme', label: 'Programme' }, { id: 'venues', label: 'Venues' }]} tab={tab}
        onTab={(id) => { setTab(id); setOpenId(null); window.scrollTo?.({ top: 0, behavior: 'instant' }) }}
        views={onProgramme && scan ? VIEWS : null} view={view} onView={setView}>
        {onProgramme && scan && <WeekStrip density={weekDensity} active={shownDays.active} plans={plans} planDays={planDays} onPick={pickDay} />}
      </Bar>
      {onProgramme && scan && (
        <div className="narrow">
          <KindRow kinds={categories.map((kind) => ({ kind, count: typeCounts.get(kind) ?? 0 }))} value={categoryFilter ? [categoryFilter] : []} onChange={([kind = null]) => {
            handleTypeFilter(kind)
            // Back to all kinds takes the venue row away, and what was chosen on it.
            if (!kind) handleVenueFilter(null)
          }} />
          {placesShown && <PlaceRow key={categoryFilter} places={places} value={activeVenueFilter} onChange={handleVenueFilter} />}
          <FilterLine parts={narrowedBy} onClear={clearNarrowed} />
        </div>
      )}

      <main className="main">
        <div className="ct-notices">
          {demo && notices.shows('demo') && <Notice onAway={() => notices.putAway('demo')}>Demo: real venues, read live. Edits and keeps stay on this page, not in Notion.</Notice>}
          {error && <Notice tone="care" role="alert" onAway={() => setError(null)}>{error}</Notice>}
          {findingsError && notices.shows('findings') && <Notice tone="care" onAway={() => notices.putAway('findings')}>{findingsError}</Notice>}
        </div>
        {!loading && <FirstRunHint swipe={prefs.swipeEnabled !== false} />}

        {tab === 'programme' ? (
          <>
            <Changes
              scan={scan ? { ...scan, changes: visibleChanges } : scan}
              dismissed={changesDismissed}
              onDismiss={handleDismissChanges}
              onOpen={handleOpenChange}
            />
            <Programme
              scan={scan}
              stale={scanStale}
              scanning={scanning}
              days={days}
              isFolded={isFolded}
              triage={triage}
              changedKeys={changedKeys}
              search={search}
              venueFilter={activeVenueFilter}
              view={view}
              plans={plans}
              radarByDay={radarByDay}
              context={{ kind: categoryFilter }}
              notices={notices}
              onOpen={openShow}
              openId={wide ? openId : null}
              kindOf={kindOf}
              onVenues={() => { setTab('venues'); setOpenId(null); window.scrollTo?.({ top: 0, behavior: 'instant' }) }}
              swipeEnabled={prefs.swipeEnabled}
              onKeep={(showing, production) => setKeeping({ showing, production })}
              onIgnore={handleIgnore}
              watchlist={watchlist}
              onWatch={handleWatch}
              // Only when you're actually looking at the watchlist: the
              // "nothing listed yet" group answers "what am I waiting on",
              // which is a question you asked, not one to answer unprompted
              // above every ordinary programme.
              awaited={statusFilter === 'watching' ? awaited : []}
              statusFilter={statusFilter}
            />
          </>
        ) : loading ? (
          <p className="empty">Loading venues…</p>
        ) : (
          <>
            <VenueList
              venues={visibleVenues}
              search={venueSearch}
              busyId={busyId}
              troubleByVenue={venueTrouble}
              cacheByVenue={venueCache}
              scanByVenue={scanByVenue}
              healthByUrl={venueHistory}
              onTest={client.mode === 'demo' ? null : (v) => testSource(v)}
              onHandCheck={handleHandCheck}
              onTogglePause={handleTogglePause}
              onEdit={(v) => { setEditing(v); setFormOpen(true) }}
              onRemove={(v) => setRemoving(v)}
            />
            <div className="venues__foot">
              <Button variant="secondary" size="sm" onClick={() => { setEditing(null); setFormOpen(true) }}>
                Add venue
              </Button>
              {sorted.length > 0 && (
                <p className="footnote">
                  {active.length === 0
                    ? 'Every venue is paused — a check would have nothing to read.'
                    : `${active.length} of ${sorted.length} read on each check.`}
                </p>
              )}
            </div>
          </>
        )}
      </main>

      <VenueForm
        open={formOpen}
        venue={editing}
        existing={venues}
        onTest={client.mode === 'demo' ? null : (v) => testSource(v)}
        onSave={handleSave}
        onClose={() => { setFormOpen(false); setEditing(null) }}
      />

      {beside && !opened && <NothingOpen />}
      {opened && (
        <EventPage
          wide={beside} kindOf={kindOf}
          production={opened} venue={venues.find((v) => v.name === opened.venue) ?? null} category={categoryFor(opened, venueCategory)} changedKeys={changedKeys}
          hidden={triage[opened.id] === TRIAGE.IGNORED} watching={Boolean(watchlist[opened.id])} savedId={opened.savedId}
          radar={sameEvent(radar, { title: opened.title, venue: opened.venue, dates: opened.showings.map((s) => s.date) })}
          onKeep={(showing, production) => setKeeping({ showing, production })} onHide={handleIgnore} onWatch={handleWatch} onClose={() => setOpenId(null)}
          prev={pager?.prev} next={pager?.next} position={pager?.position} count={pager?.count} onGo={(p) => setOpenId(p.id)} paging={!keeping}
        />
      )}

      {filterOpen && (
        <FilterSheet
          levels={filterLevels} onReset={resetFilters} when={whenFilter} onWhen={setWhenFilter} whenCounts={whenCounts}
          status={statusFilter} onStatus={setStatusFilter} facetCounts={facetCounts}
          count={`${left} left`} active={Boolean(categoryFilter || narrowedBy.length)} onClear={resetFilters} onClose={() => setFilterOpen(false)}
        />
      )}

      <KeepSheet
        open={Boolean(keeping)}
        showing={keeping?.showing}
        production={keeping?.production}
        venue={keepVenue}
        demo={client.mode === 'demo'}
        findings={findings}
        findingsUnavailable={Boolean(findingsError)}
        plansOn={plansOn}
        onSave={handleKeep}
        onClose={() => setKeeping(null)}
      />

      <ConfirmModal
        isOpen={Boolean(removing)}
        title={`Remove ${removing?.name ?? 'this venue'}?`}
        message="Its Notion row is archived, not deleted — you can restore it from Notion’s trash if you change your mind. To stop checking it without losing anything, pause it instead."
        confirmText="Remove"
        variant="danger"
        onConfirm={handleRemove}
        onCancel={() => setRemoving(null)}
      />

      <SettingsModal
        open={settingsOpen}
        prefs={prefs}
        onPrefs={setPrefs}
        counts={counts}
        onClose={() => setSettingsOpen(false)}
        onChanged={() => {
          const next = getClient()
          setClient(next)
          pushToast({ message: next.mode === 'demo' ? 'Disconnected — back to the demo venues.' : 'Notion settings saved — reading your venues.' })
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
