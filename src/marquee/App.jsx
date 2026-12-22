import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, ConfirmModal, IconButton, ToastStack, useToastStack } from '../ds'
import {
  Settings as SettingsIcon, Search as SearchIcon, X as ClearIcon,
  RefreshCw as RefreshIcon, LayoutGrid as PostersIcon, List as ListIcon,
  Star as StarIcon, Drama as TheatreIcon, Clapperboard as MovieIcon,
  Music as ConcertIcon, Ticket as EventIcon, Image as ArtIcon, Landmark as CultureIcon,
} from 'lucide-react'
import VenueList from './VenueList.jsx'
import VenueForm from './VenueForm.jsx'
import Changes from './Changes.jsx'
import Programme from './Programme.jsx'
import FilterCascade from './FilterCascade.jsx'
import WeekStrip from './WeekStrip.jsx'
import KeepSheet from './KeepSheet.jsx'
import SettingsModal from './SettingsModal.jsx'
import FirstRunHint from './FirstRunHint.jsx'
import { sortVenues, scannable, togglePaused, searchVenues, isActive } from './venues.js'
import {
  toProductions, byDate, visibleProductions, searchProductions, dropStarted, productionId, domIdFor,
  changedKeyMap, TRIAGE, venueCategoryMap, categoryFor, categoriesInUse, venuesForCategory, hallsInUse, nextDayKeys, densityForDays,
  troubleByVenue, cacheByVenue, CATEGORY_LABEL,
} from './programme.js'
import { annotateSaved, buildFindingsIndex, EMPTY_INDEX } from './findings.js'
import { summarize, wasRead, changeSignature, undismissedChanges } from './changes.js'
import { runScan, loadLastScan, testSource, loadVenueHealth } from './scanClient.js'
import { handCheckNote, localDay } from './venueHealth.js'
import { getClient, loadTriage, saveTriage, loadPrefs, savePrefs, loadDismissedChanges, saveDismissedChanges, loadWatchlist, saveWatchlist } from './store.js'
import { FACET, FACETS, applyFacet, hidesFor } from './facets.js'
import { formatDay } from './format.js'
import { writeNotifyPrefs, writeNotifyVenues, registerPeriodicSync, previewFromQuery } from './notify.js'
import { GuideLink } from '../shared/GuideLink'

/** One icon per real category (venues.js's CATEGORIES, not a hardcoded set —
 *  a category with no icon here still renders, just without one). */
const CATEGORY_ICON = {
  play: TheatreIcon,
  movie: MovieIcon,
  concert: ConcertIcon,
  event: EventIcon,
  art: ArtIcon,
  culture: CultureIcon,
}

/** Marquee.
 *
 *  Two screens: the programme (what's on, and what changed since you last looked)
 *  and the venues (what gets read). The programme is the default because the
 *  venues are a thing you set up once and the programme is the thing you check.
 */
export default function App() {
  const [client, setClient] = useState(() => getClient())
  const [tab, setTab] = useState('programme')

  const [venues, setVenues] = useState([])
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
  const [categoryFilter, setCategoryFilter] = useState(null)
  const [venueFilter, setVenueFilter] = useState(null)
  const [hallFilter, setHallFilter] = useState(null)
  const [search, setSearch] = useState('')
  // The Venues tab has its own query rather than sharing the programme's.
  // Sharing looked tidier and behaved badly: a leftover "Tomcat" would carry
  // across on a tab switch and empty the venue list with no visible cause —
  // the same trap that made a "What changed" row scroll to a card the search
  // was hiding (§9.29's finding).
  const [venueSearch, setVenueSearch] = useState('')
  const [keeping, setKeeping] = useState(null)

  const [editing, setEditing] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [findings, setFindings] = useState(EMPTY_INDEX)
  const [findingsError, setFindingsError] = useState(null)
  const [prefs, setPrefs] = useState(() => loadPrefs())
  const { toasts, push: pushStack, dismiss: dismissToast } = useToastStack()
  // One line at a time: a new message replaces the last rather than stacking,
  // so the newest answer is always the one under your thumb. An Undo stays
  // longer — after a swipe the thumb is on the far side of the screen.
  const lastToast = useRef(null)
  const pushToast = useCallback((toast) => {
    if (lastToast.current) dismissToast(lastToast.current)
    const id = pushStack({ duration: toast.actionLabel ? 7000 : 4000, ...toast })
    lastToast.current = id
    return id
  }, [pushStack, dismissToast])

  const load = useCallback(async (c) => {
    setLoading(true)
    setError(null)
    try {
      setVenues(await c.listVenues())
      setVenuesLoaded(true)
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
      setFindings(buildFindingsIndex(await c.listFindings()))
      setFindingsError(null)
    } catch (err) {
      setFindings(EMPTY_INDEX)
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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a141a' : '#f6f2ee')
  }, [prefs.theme])

  // Follow the OS while on "system": without this the chrome tint goes stale the
  // moment the device flips at sunset.
  useEffect(() => {
    if (prefs.theme !== 'system') return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mq.matches ? '#1a141a' : '#f6f2ee')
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
  }), [productions, triage, venueCategory, prefs, statusFilter])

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

  // How many productions sit behind each option, at that option's OWN level
  // of the cascade — the type counts over the whole pool, the venue counts
  // within the chosen type, the hall counts within the chosen venue. Counted
  // this way a number never moves because of something picked BELOW it,
  // which is what makes them usable for orientation rather than just decoration.
  const typeCounts = useMemo(() => {
    const counts = new Map()
    for (const p of pool) {
      const category = categoryFor(p, venueCategory)
      if (category) counts.set(category, (counts.get(category) ?? 0) + 1)
    }
    return counts
  }, [pool, venueCategory])
  const venueCounts = useMemo(() => {
    const counts = new Map()
    for (const p of byType) counts.set(p.venue, (counts.get(p.venue) ?? 0) + 1)
    return counts
  }, [byType])
  const hallCounts = useMemo(() => {
    const counts = new Map()
    for (const p of byVenue) if (p.hall) counts.set(p.hall, (counts.get(p.hall) ?? 0) + 1)
    return counts
  }, [byVenue])

  // The same filtered set feeds both the day list and the week strip below —
  // computed once so the two never disagree about what's currently visible.
  const searched = useMemo(() => searchProductions(
    activeHallFilter ? byVenue.filter((p) => p.hall === activeHallFilter) : byVenue,
    search,
  ), [byVenue, activeHallFilter, search])

  // The status facet, applied last: it narrows whatever the cascade and the
  // search already chose rather than taking part in either. The preferences
  // are already settled in `pool` above, so this only has to ask the facet's
  // own question — hence `prefs: {}` here, and `applyFacet`'s full form for
  // the chip counts below.
  const visibleProductionsFlat = useMemo(
    () => applyFacet(searched, statusFilter, { prefs: { showIgnored: true }, triage, watchlist, changedKeys }),
    [searched, statusFilter, triage, watchlist, changedKeys],
  )

  const days = useMemo(() => byDate(visibleProductionsFlat), [visibleProductionsFlat])

  // Today plus the next six, and how many productions land on each — cheap
  // enough (seven date constructions, one pass over the visible productions)
  // to recompute on every render rather than chase exactly when "today"
  // itself should invalidate a memo.
  const weekDensity = densityForDays(visibleProductionsFlat, nextDayKeys(new Date()))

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
  }

  /** The three levels, top to leaf, exactly as the cascade draws them: each
   *  one's options already scoped by its parents, each one's `focus` (what
   *  its own crumb in the path line does) dropping only the levels BELOW it. */
  const filterLevels = useMemo(() => [
    {
      id: 'type',
      label: 'Type',
      value: categoryFilter,
      valueLabel: categoryFilter ? CATEGORY_LABEL[categoryFilter] ?? categoryFilter : null,
      options: categories.map((c) => ({
        key: c,
        label: CATEGORY_LABEL[c] ?? c,
        icon: CATEGORY_ICON[c],
        count: typeCounts.get(c) ?? 0,
      })),
      allIcon: StarIcon,
      allCount: pool.length,
      onChange: handleTypeFilter,
      focus: () => { setVenueFilter(null); setHallFilter(null) },
    },
    {
      id: 'venue',
      label: 'Venue',
      value: activeVenueFilter,
      options: venuesInScope.map((v) => ({ key: v.name, label: v.name, count: venueCounts.get(v.name) ?? 0 })),
      allCount: byType.length,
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
      allCount: byVenue.length,
      onChange: setHallFilter,
    },
  // handleTypeFilter/handleVenueFilter are re-created every render by design
  // (they close over the current filters); the level list only has to be
  // stable across renders where nothing it DISPLAYS changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [categories, typeCounts, venuesInScope, venueCounts, hallOptions, hallCounts,
    categoryFilter, activeVenueFilter, activeHallFilter, pool.length, byType.length, byVenue.length])

  /** Watch a sold-out production, or stop watching it. Stored by
   *  productionId, with enough of the production to render a row once it has
   *  dropped out of the programme entirely — which is exactly when a watch
   *  starts earning its keep (store.js). `forget` comes from the Watching
   *  list's own "Stop watching", where there is no production left to pass. */
  const handleWatch = (production, { forget = false } = {}) => {
    const id = production?.id
    if (!id) return
    setWatchlistState((current) => {
      const next = { ...current }
      if (forget || next[id]) {
        delete next[id]
      } else {
        next[id] = {
          title: production.title,
          venue: production.venue,
          watchedAt: new Date().toISOString(),
          // The night you couldn't get into — worth keeping so the Watching
          // list can say what you missed rather than just naming the show.
          missedDate: production.showings?.[0]?.date ?? null,
        }
      }
      saveWatchlist(next)
      return next
    })
    const before = watchlist[id]
    if (!forget && !before) {
      pushToast({
        message: `Watching “${production.title}” — you’ll see it here if it comes back.`,
        actionLabel: 'Undo',
        onAction: () => restoreWatch(id, null),
      })
    } else if (before) {
      pushToast({
        message: `Stopped watching “${before.title}”.`,
        actionLabel: 'Undo',
        onAction: () => restoreWatch(id, before),
      })
    }
  }

  /** Undo for a watch or an unwatch: put that one entry back exactly as it was. */
  function restoreWatch(id, entry) {
    setWatchlistState((current) => {
      const next = { ...current }
      if (entry) next[id] = entry
      else delete next[id]
      saveWatchlist(next)
      return next
    })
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
    const ctx = { prefs, triage, watchlist, changedKeys }
    const counts = new Map(FACETS.map((f) => [f.id, applyFacet(facetScope, f, ctx).length]))
    // The one number that isn't just a filtered length: what you're watching
    // includes the shows with no date anywhere, which are the whole reason the
    // watchlist exists and are listed above the programme rather than in it.
    counts.set(FACET.WATCHING, (counts.get(FACET.WATCHING) ?? 0) + awaited.length)
    return counts
  }, [facetScope, prefs, triage, watchlist, changedKeys, awaited])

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
  }, [client.mode, venueUrlsKey, scan?.checkedAt])

  // See changes.js's undismissedChanges for what this filters and why.
  const visibleChanges = useMemo(() => undismissedChanges(scan?.changes, dismissedKeys), [scan, dismissedKeys])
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
    kept: productions.filter((p) => p.savedAll).length,
  }), [productions, triage])

  function setTriage(id, state) {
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
    setTriage(production.id, ignoring ? TRIAGE.IGNORED : null)
    pushToast({
      message: ignoring
        ? `Ignored “${production.title}” — hidden from the programme.`
        : `“${production.title}” is back in the programme.`,
      actionLabel: 'Undo',
      onAction: () => setTriage(production.id, was),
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
          const saved = await client.recordScan(venueResult.venueId, {
            // Only a read moves Last Checked (§9.98); a failure is dated
            // inside Last Result by `summarize` instead.
            checkedAt: wasRead(venueResult) ? venueResult.checkedAt : null,
            result: summarize(venueResult),
          })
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
      message: `Kept “${draft.name}”.`,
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
    setCategoryFilter(null)
    setVenueFilter(null)
    setHallFilter(null)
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
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.remove('prod--flash')
      void el.offsetWidth // restart the animation even if this row was just flashed
      el.classList.add('prod--flash')
      el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    }, 0)
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__heading">
          <h1 className="topbar__title">Marquee</h1>
          <p className="topbar__sub">
            {client.mode === 'demo'
              ? 'demo · not connected to Notion'
              : scan?.scannedAt
                ? `last checked ${formatDay(scan.scannedAt.slice(0, 10), { relative: true })}`
                : `${active.length} venue${active.length === 1 ? '' : 's'} watched`}
          </p>
        </div>

        <div className="topbar__actions">
          {/* Accent-filled via IconButton's own `selected` — the same
              background/foreground tokens `Check venues` used as a text
              Button, carried over rather than reinvented, so the primary
              action still reads as the one with weight even icon-only. */}
          {/* A real labelled button now, not a filled icon: the one action
              the app exists for should say what it does (feedback pass,
              2026-12-21). "Check" alone under 400px so the row never wraps;
              the full name stays the accessible one. */}
          <Button
            size="sm"
            className="topbar__scan"
            aria-label={scanning ? 'Checking venues…' : 'Check venues'}
            title={active.length === 0 ? 'Every venue is paused — nothing to check' : 'Read every active venue’s programme now'}
            onClick={handleScan}
            disabled={scanning || loading || active.length === 0}
          >
            <RefreshIcon size={16} aria-hidden="true" className={scanning ? 'topbar__scan-icon--spinning' : ''} />
            <span className="topbar__scan-long" aria-hidden="true">{scanning ? 'Checking…' : 'Check venues'}</span>
            <span className="topbar__scan-short" aria-hidden="true">{scanning ? 'Checking…' : 'Check'}</span>
          </Button>
          {/* A deliberately different, still theme-native colour (--color-success,
              already this palette's "positive" token) from Check venues' accent
              fill — distinct at a glance in the same row, never a third raw
              colour invented for this alone. Icon reflects the layout you'd
              SWITCH TO, matching the toggle Programme.jsx used to render inline
              before it moved up here to free the vertical space it took.

              Shown only where it does something: on the Programme tab, with a
              programme actually on screen. Moving it up here from inside
              Programme.jsx lost that gate — it kept rendering over the Venues
              list and before the first check, where pressing it silently
              changed a preference with nothing to show for it. */}
          {tab === 'programme' && days.length > 0 && (
            <IconButton
              size="sm"
              aria-label={prefs.viewMode === 'posters' ? 'Switch to list view' : 'Switch to poster view'}
              title={prefs.viewMode === 'posters' ? 'Switch to list view' : 'Switch to poster view'}
              onClick={() => setPrefs((p) => ({ ...p, viewMode: p.viewMode === 'posters' ? 'list' : 'posters' }))}
            >
              {prefs.viewMode === 'posters'
                ? <ListIcon size={18} className="topbar__view-icon" />
                : <PostersIcon size={18} className="topbar__view-icon" />}
            </IconButton>
          )}
          <GuideLink href="/marquee-guide.html" size={18} className="topbar__guide" />
          <IconButton size="sm" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>
            <SettingsIcon size={18} />
          </IconButton>
        </div>
      </header>

      {/* Tabs and search share one row, search to the right of Venues —
          `nowrap` is load-bearing here: `.tabs` never shrinks (it's just two
          short words) and `.search` is what gives up width first, down to
          its own floor, so the row itself never drops to a second line
          however narrow the screen gets. Present on BOTH tabs, searching
          whatever the tab in front is actually showing — it used to vanish
          on the Venues tab, leaving that screen with no way to narrow it. */}
      <div className="tabs-row">
        <nav className="tabs" aria-label="Views">
          <button
            type="button"
            className={`tab ${tab === 'programme' ? 'tab--on' : ''}`}
            onClick={() => setTab('programme')}
            aria-current={tab === 'programme'}
          >
            Programme
          </button>
          <button
            type="button"
            className={`tab ${tab === 'venues' ? 'tab--on' : ''}`}
            onClick={() => setTab('venues')}
            aria-current={tab === 'venues'}
          >
            Venues
          </button>
        </nav>

        <div className="search">
          <SearchIcon size={14} aria-hidden="true" />
          <input
            type="search"
            value={onProgramme ? search : venueSearch}
            onChange={(e) => (onProgramme ? setSearch : setVenueSearch)(e.target.value)}
            placeholder="Search…"
            aria-label={onProgramme
              ? 'Search the programme by title or venue'
              : 'Search your venues by name, area or address'}
          />
          {(onProgramme ? search : venueSearch) && (
            <button
              type="button"
              className="search__clear"
              aria-label="Clear search"
              onClick={() => (onProgramme ? setSearch : setVenueSearch)('')}
            >
              <ClearIcon size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Day navigation FIRST, fixed here right under the tabs — nothing below
          it (category, venue, any filter) can ever move it, whatever gets
          picked. It used to sit below the filter tiers, where a venue row
          appearing or disappearing as you tried different categories visibly
          shifted the one piece of chrome you use to orient by DAY, not by
          filter. */}
      {tab === 'programme' && scan && <WeekStrip density={weekDensity} />}

      {/* The whole cascade, right under the week strip and above everything
          else: type → venue → hall, every level that has a choice to offer
          on screen at once, each scoped by the ones above it (§9.60). One
          component rather than three rows assembled here, because the bug it
          replaces was precisely three rows each deciding their own scope and
          none of them agreeing. Programme-tab only: the Venues tab has its
          own search, not this. */}
      {tab === 'programme' && <FilterCascade levels={filterLevels} onReset={resetFilters} />}

      {/* Facets, deliberately BELOW the cascade and styled apart from it: they
          ask what STATE a production is in — changed, on sale, sold out, kept,
          watched, ignored — and cut across type/venue/hall rather than
          narrowing within them. Putting them in that chain would break the one
          rule it keeps (§9.60). The row scrolls sideways like the cascade's own
          rows rather than wrapping, and every facet is always drawn: a Kept
          reading 0 is a real answer, the same way a venue reading 0 is. */}
      {tab === 'programme' && scan && (searched.length > 0 || awaited.length > 0 || statusFilter) && (
        <div className="facets" role="group" aria-label="Show">
          <span className="facets__label" aria-hidden="true">Show</span>
          <div className="facets__track">
            <button
              type="button"
              className={`facet ${!statusFilter ? 'facet--on' : ''}`}
              aria-pressed={!statusFilter}
              title="Everything the cascade above and your Settings leave standing"
              onClick={() => setStatusFilter(null)}
            >
              Everything
            </button>
            {FACETS.map((facet) => (
              <button
                key={facet.id}
                type="button"
                className={`facet ${statusFilter === facet.id ? 'facet--on' : ''}`}
                aria-pressed={statusFilter === facet.id}
                title={facet.title}
                onClick={() => setStatusFilter(statusFilter === facet.id ? null : facet.id)}
              >
                {facet.label}
                {/* Hidden from the accessible name, which is the label alone —
                    otherwise every chip announces as "Kept 0" and no two are
                    addressable by the name a person would actually say. */}
                <span className="facet__count" aria-hidden="true">{facetCounts.get(facet.id) ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <main className={`main ${prefs.compactList ? 'main--compact' : ''}`}>
        {client.mode === 'demo' && (
          <p className="banner">
            Demo: real venues, read live. Edits and keeps stay on this page, not in Notion.
          </p>
        )}

        {error && <p className="warn warn--stop" role="alert">{error}</p>}
        {!loading && <FirstRunHint swipe={prefs.swipeEnabled !== false} />}
        {findingsError && <p className="warn">{findingsError}</p>}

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
              triage={triage}
              changedKeys={changedKeys}
              search={search}
              venueFilter={activeVenueFilter}
              viewMode={prefs.viewMode}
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

      <KeepSheet
        open={Boolean(keeping)}
        showing={keeping?.showing}
        production={keeping?.production}
        venue={keepVenue}
        demo={client.mode === 'demo'}
        findings={findings}
        findingsUnavailable={Boolean(findingsError)}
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
