import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { McpConnector } from './lib/mcp-connector'
import { changedGameFields } from './lib/gameDiff'
import { describeNotionError, classifyNotionError, isTransientNotionError } from './lib/notionErrors'
import { steamReviewScore } from './lib/steamReviews'
import { localToday } from './lib/completionTracking'
import { readReleaseStatus, isIgnored as isIgnoredStatus, isActiveCollectionGame } from './lib/releaseStatus'
import { abandonChange, withReason } from './lib/abandonReason'
import { isPlayNext, playNextBlock, losesPlayNext, PLAY_NEXT_COMFORTABLE } from './lib/playNext'
import { TimelineView } from './components/TimelineView'
import { FilterPanel } from './components/FilterPanel'
import { CoverGrid } from './components/CoverGrid'
import { GamePage } from './components/GamePage'
import { NowView } from './components/NowView'
import { NewsBanners } from './components/NewsBanners'
import { BackLayer } from './components/BackLayer'
import { StatsView } from './components/StatsView'
import { WatchlistView } from './components/WatchlistView'
import { OnboardingWizard } from './components/OnboardingWizard'
import { GameEditorModal } from './components/GameEditorModal'
import { SettingsModal } from './components/SettingsModal'
import { DiscountModal } from './components/DiscountModal'
import { RandomGameModal } from './components/RandomGameModal'
import {
  isDiscountBannerSnoozed, snoozeDiscountBanner, detectPriceDrops,
  isDiscountBannerPersistent
} from './lib/priceTracking'
import {
  isReleaseBannerSnoozed, snoozeReleaseBanner, isReleaseBannerPersistent,
  isUpcomingBannerSnoozed, snoozeUpcomingBanner, isUpcomingBannerPersistent,
  getRecentlyReleasedGames, takeUnnudgedRecentlyReleased, sortComingSoonSoonestFirst
} from './lib/releaseTracking'
import { NO_FILTERS, applyFilters, activeFilters } from './lib/collectionFilters'
import { readGamesCopy, saveGamesCopy, clearGamesCopy } from './lib/gamesCache'
import { downloadHtml, downloadJson } from './lib/exportGames'
import { GuideLink } from '../shared/GuideLink'

const SORT_OPTIONS = [
  { value: 'timeline', label: 'Timeline', group: 'TIME' },
  { value: 'recent', label: 'Recently Added', group: 'TIME' },
  // 'rating' kept as the stored value (so an existing saved cd_sort_by
  // preference isn't silently reset) — only the label changes, to
  // disambiguate from the new Steam-sourced sort right below it.
  { value: 'rating', label: 'My Rating', group: 'METRICS' },
  { value: 'steamRating', label: 'Steam Rating', group: 'METRICS' },
  { value: 'alpha', label: 'Alphabetical', group: 'METRICS' },
  { value: 'longest', label: 'Longest', group: 'METRICS' },
  { value: 'shortest', label: 'Shortest', group: 'METRICS' },
  { value: 'priceAsc', label: 'Price (Asc)', group: 'METRICS' },
  { value: 'priceDesc', label: 'Price (Desc)', group: 'METRICS' }
]
// 'Play Next' isn't a status, but it narrows the list the same way, one chip at a time.
const STATUS_FILTERS = ['All', 'Play Next', 'Backlog', 'Playing', 'Completed', 'Abandoned']

// Rating is a final verdict on a game you're actually done with — either
// played it through (Completed) or given up on it for good (Abandoned;
// "not my cup of tea" is itself a rating-worthy verdict). Moving OUT of
// both of those into Backlog/Playing clears a stale rating the same way
// leaving Completed clears Completed At, rather than silently carrying
// last time's rating onto a game that isn't actually judged anymore.
// Moving BETWEEN Completed and Abandoned keeps the rating — both are
// final-verdict states. Shared by handleUpdateStatus (GameCard's status
// pills, which always pass the game's own current rating unchanged) and
// handleSaveGame (the Editor, whose rating field just gets hidden — not
// cleared — once the picked status moves out of a final-verdict state).
const FINAL_VERDICT_STATUSES = new Set(['Completed', 'Abandoned'])

// Nothing on a card changes these, so a list sorted by one can be sorted afresh at any
// time without a card moving under your finger, and a game just added lands in its place.
const STEADY_SORTS = ['timeline', 'recent', 'alpha']

const TOAST_DURATION = { info: 3500, warn: 6000, error: 8000 }
// Most call sites (including the Editor and the Watchlist via onToast) pass a plain
// string, so tone is read from the wording they already use.
function toastToneOf(msg) {
  const s = String(msg || '')
  if (/FAILED|failed|Couldn't|Could not|Error|error/.test(s)) return 'error'
  if (s.startsWith('⚠')) return 'warn'
  return 'info'
}

// The four places in the menu. The app opens on Now, and Back returns to it.
const PLACES = [['now', 'Now'], ['collection', 'Collection'], ['watchlist', 'Watchlist'], ['stats', 'Stats']]

// "14:05" today, "20 Dec, 14:05" otherwise: an offline copy can be days old.
function whenLoaded(date) {
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

function DiceIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" />
      {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" fill="currentColor" stroke="none" />)}
    </svg>
  )
}

function hasLiveNotionConfig() {
  return Boolean(localStorage.getItem('cd_notion_token') && localStorage.getItem('cd_notion_db'))
}
function resolveRatingOnStatusChange(prevStatus, nextStatus, requestedRating) {
  const wasFinalVerdict = FINAL_VERDICT_STATUSES.has(prevStatus)
  const isFinalVerdict = FINAL_VERDICT_STATUSES.has(nextStatus)
  return (wasFinalVerdict && !isFinalVerdict) ? null : requestedRating
}

export function App() {
  const [isInitialized, setIsInitialized] = useState(McpConnector.isInitialized())
  // Opens on the copy kept on this device, while Notion is asked for the current one.
  const [copy] = useState(() => readGamesCopy())
  const [games, setGames] = useState(copy?.games || [])
  const [view, setView] = useState('now') // one of PLACES
  // The game pages open on top of the view, the last one showing. Each keeps where
  // the screen beneath it was scrolled to, for the way back.
  const [pages, setPages] = useState([]) // [{ id, scroll }]
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isDiscountOpen, setIsDiscountOpen] = useState(false)
  const [isRandomOpen, setIsRandomOpen] = useState(false) // false | 'backlog' | 'playnext' (what to roll from)
  const [editingGame, setEditingGame] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  
  // Collection filters
  const [filterValues, setFilterValues] = useState(NO_FILTERS)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [layout, setLayout] = useState(() => (localStorage.getItem('cd_layout') === 'covers' ? 'covers' : 'list'))
  const [isCompact, setIsCompact] = useState(() => localStorage.getItem('cd_compact') === 'true')
  const [activeTags, setActiveTags] = useState([])
  // Matched exactly. Tapping a name anywhere in the app sets one; the filters can add more.
  const [activeDevelopers, setActiveDevelopers] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  // Sort/status filter survive a reload (theme and CRT mode already did) —
  // guarded against a corrupted/stale localStorage value falling outside the
  // known option set.
  const [sortBy, setSortBy] = useState(() => {
    const saved = localStorage.getItem('cd_sort_by')
    return SORT_OPTIONS.some(o => o.value === saved) ? saved : 'timeline'
  })
  const [statusFilter, setStatusFilter] = useState(() => {
    const saved = localStorage.getItem('cd_status_filter')
    return STATUS_FILTERS.includes(saved) ? saved : 'All'
  })
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false)
  const sortMenuRef = useRef(null)
  const sortTriggerRef = useRef(null)

  // Toasts stack (newest last, at most three) and each owns its own timer.
  // The old single-slot version shared one message and fired an untracked
  // 3s setTimeout per call, so an earlier toast's timer cleared a newer
  // message early, and two toasts in one tick (price drop + release nudge
  // in loadGames) meant the first was never seen at all. Failures and
  // warnings stay up longer than routine confirmations, and any toast can
  // be dismissed by clicking it.
  const [toasts, setToasts] = useState([])
  const toastIdRef = useRef(0)
  const dismissToast = (id) => setToasts(prev => prev.filter(t => t.id !== id))
  const showToast = (msg, opts = {}) => {
    const tone = opts.tone || toastToneOf(msg)
    const id = ++toastIdRef.current
    const duration = opts.duration ?? TOAST_DURATION[tone]
    setToasts(prev => [...prev.slice(-2), { id, msg, tone }])
    setTimeout(() => dismissToast(id), duration)
  }

  // Whether writes go to a real Notion database or to this browser's demo
  // copy — shown in the header so the two are never mistaken for each other.
  const [isLiveNotion, setIsLiveNotion] = useState(() => hasLiveNotionConfig())

  const [isBannerSnoozed, setIsBannerSnoozed] = useState(() => isDiscountBannerSnoozed())
  const [isBannerPersistent, setIsBannerPersistent] = useState(() => isDiscountBannerPersistent())
  const dismissDiscountBanner = () => {
    snoozeDiscountBanner(24)
    setIsBannerSnoozed(true)
  }

  const [isReleaseSnoozed, setIsReleaseSnoozed] = useState(() => isReleaseBannerSnoozed())
  const [isReleasePersistent, setIsReleasePersistent] = useState(() => isReleaseBannerPersistent())
  const dismissReleaseBanner = () => {
    snoozeReleaseBanner(24)
    setIsReleaseSnoozed(true)
  }

  const [isUpcomingSnoozed, setIsUpcomingSnoozed] = useState(() => isUpcomingBannerSnoozed())
  const [isUpcomingPersistent, setIsUpcomingPersistent] = useState(() => isUpcomingBannerPersistent())
  const dismissUpcomingBanner = () => {
    snoozeUpcomingBanner(24)
    setIsUpcomingSnoozed(true)
  }

  const [syncError, setSyncError] = useState(null)
  const [lastLoadedAt, setLastLoadedAt] = useState(copy?.at || null)

  // Going to a place closes any game page, and starts it from the top.
  const goTo = (place) => {
    setPages([])
    setView(place)
    setIsRandomOpen(false)
    window.scrollTo(0, 0)
  }
  const openGame = (game) => {
    setIsRandomOpen(false)
    setPages(prev => [...prev, { id: game.id, scroll: window.scrollY }])
  }
  const scrollBackRef = useRef(null)
  const closeGame = () => {
    scrollBackRef.current = pages[pages.length - 1]?.scroll ?? 0
    setPages(prev => prev.slice(0, -1))
  }
  // Before the browser paints, so the list never flashes at the wrong place.
  useLayoutEffect(() => {
    if (scrollBackRef.current !== null) window.scrollTo(0, scrollBackRef.current)
    else if (pages.length > 0) window.scrollTo(0, 0)
    scrollBackRef.current = null
  }, [pages])

  // Every change to a collection that came from Notion goes into the copy too.
  useEffect(() => {
    if (lastLoadedAt && hasLiveNotionConfig()) saveGamesCopy(games, lastLoadedAt)
  }, [games, lastLoadedAt])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable) {
        return
      }
      // `/` and `n` are single-key shortcuts for the main screen only: never
      // with a modifier (Cmd/Ctrl+N belongs to the browser), and never while
      // a modal is up — `n` used to open a second Editor on top of Settings
      // or the Random roll when focus sat on one of their buttons.
      const modalOpen = Boolean(document.querySelector('.cd-modal-overlay'))
      if ((e.key === '/' || e.key.toLowerCase() === 'n') && (e.metaKey || e.ctrlKey || e.altKey || modalOpen)) {
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        setPages([])
        setView('collection')
        requestAnimationFrame(() => document.querySelector('.cd-search-input-slim')?.focus())
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        setEditingGame(null)
        setIsEditorOpen(true)
      } else if (e.key === 'Escape') {
        setIsSortMenuOpen(false)
        setIsDiscountOpen(false)
        setIsRandomOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Close sort menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (isSortMenuOpen && !e.target.closest('.cd-custom-select-container')) {
        setIsSortMenuOpen(false)
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [isSortMenuOpen])

  useEffect(() => { localStorage.setItem('cd_sort_by', sortBy) }, [sortBy])
  useEffect(() => { localStorage.setItem('cd_status_filter', statusFilter) }, [statusFilter])
  useEffect(() => { localStorage.setItem('cd_layout', layout) }, [layout])

  const selectSort = (value) => {
    setSortBy(value)
    setIsSortMenuOpen(false)
    // The button that was focused inside the menu is about to unmount —
    // move focus back to the trigger rather than letting it fall to <body>.
    sortTriggerRef.current?.focus()
  }

  const openSortMenu = () => {
    setIsSortMenuOpen(true)
    // Menu options render on the next tick; focus the currently-active one
    // (or the first) so arrow keys immediately have something to move from.
    requestAnimationFrame(() => {
      const buttons = sortMenuRef.current?.querySelectorAll('.cd-sort-option')
      if (!buttons || buttons.length === 0) return
      const activeIndex = SORT_OPTIONS.findIndex(o => o.value === sortBy)
      buttons[activeIndex >= 0 ? activeIndex : 0]?.focus()
    })
  }

  const handleSortTriggerKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      openSortMenu()
    }
  }

  const handleSortMenuKeyDown = (e) => {
    const buttons = Array.from(sortMenuRef.current?.querySelectorAll('.cd-sort-option') || [])
    if (buttons.length === 0) return
    const currentIndex = buttons.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      buttons[(currentIndex + 1) % buttons.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      buttons[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      buttons[buttons.length - 1]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setIsSortMenuOpen(false)
      sortTriggerRef.current?.focus()
    }
  }

  // Every load gets a sequence number; only the newest one may write state.
  // Settings' save, [RETRY] and the initial mount can all call this, and an
  // older, slower response used to be able to land last and overwrite a
  // newer one (or clear isLoading while the newer request was still out).
  const loadSeqRef = useRef(0)

  // The offline copy can be changed while Notion is still being asked for the
  // current collection, and the answer may have been read before that change
  // landed. Those games keep what is on screen: id -> when its last write
  // ended, or Infinity while one is out.
  const writtenAtRef = useRef(new Map())
  const tracked = async (id, write) => {
    writtenAtRef.current.set(id, Infinity)
    try {
      return await write()
    } finally {
      writtenAtRef.current.set(id, Date.now())
    }
  }
  const keepNewerWrites = (data, prev, startedAt) => {
    const isNewer = (id) => (writtenAtRef.current.get(id) ?? 0) >= startedAt
    if (![...writtenAtRef.current.keys()].some(isNewer)) return data
    const here = new Map(prev.map(g => [g.id, g]))
    const inData = new Set(data.map(g => g.id))
    return [
      ...data.filter(g => !isNewer(g.id) || here.has(g.id)).map(g => (isNewer(g.id) ? here.get(g.id) : g)),
      ...prev.filter(g => isNewer(g.id) && !inData.has(g.id)) // added meanwhile
    ]
  }
  const loadGames = async () => {
    const seq = ++loadSeqRef.current
    const startedAt = Date.now()
    setIsLoading(true)
    try {
      const data = await McpConnector.getGames()
      if (seq !== loadSeqRef.current) return
      sortOrderRef.current = { key: null, order: [] } // new data: sort it afresh
      setGames(prev => keepNewerWrites(data, prev, startedAt))
      setSyncError(null)
      setLastLoadedAt(new Date())

      // Compare against prices we've seen before (e.g. after last night's pricing
      // cron ran) and surface any drops — the cron itself has no way to reach an
      // open browser tab, so this is the client-side equivalent of a push.
      // Folded into one toast with the release nudge below when both fire, so
      // neither is lost under the other.
      const notices = []
      const drops = detectPriceDrops(data.filter(g => !isIgnoredStatus(g)))
      if (drops.length > 0) {
        const label = drops.length === 1 ? drops[0].title : `${drops.length} GAMES`
        notices.push(`PRICE DROP: ${label}`)
      }

      // One-time nudge per game the first time we see it as recently
      // released — closes the empty-tags/journal gap a Watchlist add leaves
      // behind, right when it's most relevant to fill in.
      const freshlyReleased = takeUnnudgedRecentlyReleased(data)
      if (freshlyReleased.length > 0) {
        notices.push(freshlyReleased.length === 1
          ? `🎉 ${freshlyReleased[0].title} just released — add tags & notes?`
          : `🎉 ${freshlyReleased.length} games just released — check the Watchlist to add tags & notes.`)
      }
      if (notices.length > 0) showToast(notices.join(' · '), { tone: 'info', duration: 6000 })
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      // Distinct from "0 records found" — a bad token or a rate-limit previously
      // looked identical to a genuinely empty collection. The error object is
      // kept (not just its message) so the banner can say what kind of failure
      // it was and offer the matching way out.
      setSyncError(err || new Error('Failed to reach Notion.'))
    } finally {
      if (seq === loadSeqRef.current) setIsLoading(false)
    }
  }

  useEffect(() => {
    const savedTheme = typeof localStorage !== 'undefined' ? (localStorage.getItem('cd_theme') || 'union') : 'union'
    document.documentElement.setAttribute('data-theme', savedTheme)
  }, [])

  const [crtEffect, setCrtEffect] = useState(() => localStorage.getItem('cd_crt_effect') === 'true')
  useEffect(() => {
    document.documentElement.setAttribute('data-crt', crtEffect ? 'true' : 'false')
  }, [crtEffect])

  useEffect(() => {
    if (isInitialized) {
      loadGames()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized])

  const handleOnboardingComplete = () => {
    McpConnector.initializeMockData()
    setIsInitialized(true)
  }

  // These three mutations used to end with a full loadGames() re-fetch of the
  // entire (paginated) collection just to reflect one edit — slow, and a visible
  // flicker as every card re-rendered. They now update local state immediately
  // and roll back with a toast if the underlying write actually fails.
  //
  // Rollback is per game, not a snapshot of the whole array. Restoring the
  // array as it stood when the write began also undid every other change made
  // while that write was in flight — rate game A, then change game B's status,
  // and A's failure silently reverted B in the UI though B's write succeeded.
  // Each write also takes a per-game sequence number: a failed write only
  // rolls back if no newer write to the same game has started since, because
  // that newer write carries the newer values to Notion either way.
  const writeSeqRef = useRef(new Map())
  const beginWrite = (id) => {
    const n = (writeSeqRef.current.get(id) || 0) + 1
    writeSeqRef.current.set(id, n)
    return n
  }
  const isLatestWrite = (id, n) => writeSeqRef.current.get(id) === n
  const restoreGame = (original) => {
    setGames(prev => prev.map(g => g.id === original.id ? original : g))
  }

  // Both properties exist in Notion (or this is the demo, which has no schema).
  const abandonReady = useMemo(() => !isLiveNotion || games.some(g => g.abandonReason !== undefined && g.abandonedAt !== undefined), [games, isLiveNotion])

  // Resolves true when the write landed, false when it failed (and has been
  // rolled back and reported). the Watchlist's add/ignore rely on this: before, a
  // failure was swallowed here and the Watchlist went on to report success and drop
  // the candidate.
  const handleSaveGame = async (gameData, { announce = false } = {}) => {
    const isNew = !gameData.id
    const oldGame = !isNew ? games.find(g => g.id === gameData.id) : null
    // The Editor's rating field is only hidden (not cleared) once the
    // picked status moves out of a final-verdict state — see
    // resolveRatingOnStatusChange's header comment. Without this, a save
    // that changes status away from Completed/Abandoned while the form
    // still holds the old rating value would silently carry it forward.
    // No-ops for a brand-new add (no oldGame to have "left" a status from).
    gameData = { ...gameData, rating: resolveRatingOnStatusChange(oldGame?.status, gameData.status, gameData.rating) }
    // The Play Next rule holds on every path into Notion, whatever the form said.
    if (gameData.playNext && playNextBlock(gameData)) gameData.playNext = false
    // So does the date a game was given up, and both go when you return to it.
    if (abandonReady) {
      gameData = { ...gameData, ...abandonChange(oldGame?.status, gameData.status) }
      if (gameData.status === 'Abandoned' && gameData.abandonReason) gameData = withReason(gameData, gameData.abandonReason)
      else if (gameData.status !== 'Abandoned' && gameData.abandonReason) gameData.abandonReason = null
    }
    // What this save is a change *to*: the record the editor opened with, or
    // the current one for saves that don't come from the editor. Only fields
    // that differ from it are applied locally and written to Notion, so a
    // price or release flip that arrived while the editor was open survives.
    const baseline = isNew ? null : (editingGame && editingGame.id === gameData.id ? editingGame : oldGame)
    const changes = isNew ? null : changedGameFields(baseline, gameData)
    const seq = !isNew ? beginWrite(gameData.id) : 0
    if (!isNew) {
      setGames(prev => prev.map(g => g.id === gameData.id ? { ...g, ...changes } : g))
    }
    setIsEditorOpen(false)
    setEditingGame(null)
    if (isNew) {
      try {
        // addGame now sets the page cover in the creation payload itself, so
        // no separate updateGameCover round-trip is needed here. Guarantee the
        // cover is present in local state regardless of what Notion echoes back.
        const added = await McpConnector.addGame(gameData)
        writtenAtRef.current.set(added.id, Date.now())
        setGames(prev => [...prev, { ...gameData, ...added, coverUrl: gameData.coverUrl || added.coverUrl || '' }])
        if (announce) showToast(`SAVED: ${gameData.title}`)
        return true
      } catch (err) {
        // Nothing was added locally, so there is nothing to roll back — the
        // toast is the whole story. Not retried automatically: a create that
        // timed out may still have landed, and a blind retry would duplicate it.
        showToast(`SAVE FAILED: "${gameData.title}" was not added. ${describeNotionError(err)}`)
        return false
      }
    }
    try {
      await tracked(gameData.id, () => McpConnector.updateGame(gameData.id, gameData, baseline))
    } catch (err) {
      if (oldGame && isLatestWrite(gameData.id, seq)) restoreGame(oldGame)
      showToast(`SAVE FAILED: changes to "${gameData.title}" were not saved. ${describeNotionError(err)}`)
      return false
    }
    // Only rewrite the page cover when it actually changed — otherwise a
    // routine edit (status, rating, tags) would needlessly re-PATCH the
    // cover on every save. A separate request: if it alone fails, the
    // properties above DID save, so only the cover is reverted — rolling
    // back everything would show old values Notion no longer holds.
    if (gameData.coverUrl !== undefined && gameData.coverUrl !== baseline?.coverUrl) {
      try {
        await tracked(gameData.id, () => McpConnector.updateGameCover(gameData.id, gameData.coverUrl))
      } catch (err) {
        if (isLatestWrite(gameData.id, seq)) {
          setGames(prev => prev.map(g => g.id === gameData.id ? { ...g, coverUrl: oldGame?.coverUrl || '' } : g))
        }
        showToast(`⚠ "${gameData.title}" saved, but the cover image did not update. ${describeNotionError(err)}`)
        return true
      }
    }
    if (announce) showToast(`SAVED: ${gameData.title}`)
    return true
  }

  const handleUpdateStatus = async (id, status, rating) => {
    const prevGame = games.find(g => g.id === id)
    const wasCompleted = prevGame?.status === 'Completed'
    const isCompleted = status === 'Completed'

    // Completed At is only ever stamped on an *observed* transition through
    // this exact code path — never on a direct add or Editor save of an
    // already-Completed game (same rule as Released At in
    // watchlistResolver.js). `undefined` means "leave it alone": only a
    // genuine Backlog/Playing/Abandoned <-> Completed flip writes anything,
    // and only once the schema patch is present (prevGame.completedAt !== undefined).
    let completedAt
    if (prevGame && prevGame.completedAt !== undefined) {
      if (!wasCompleted && isCompleted) completedAt = localToday()
      else if (wasCompleted && !isCompleted) completedAt = null
    }

    // See resolveRatingOnStatusChange's header comment. GameCard's
    // status-pill buttons always pass the game's own current rating
    // unchanged, so without this a rating set once would linger forever;
    // the star-rating buttons never trigger the clearing branch — they
    // always pass the game's own current status.
    const nextRating = resolveRatingOnStatusChange(prevGame?.status, status, rating)

    const offShortlist = losesPlayNext(prevGame, status)

    const abandon = abandonReady && prevGame ? abandonChange(prevGame.status, status) : null

    // Keep the card where it is for this view (see pinnedRef).
    if (prevGame) pinnedRef.current.ids.add(id)

    const seq = beginWrite(id)
    setGames(prev => prev.map(g => g.id === id ? { ...g, status, rating: nextRating, ...(completedAt !== undefined ? { completedAt } : {}), ...(offShortlist ? { playNext: false } : {}), ...abandon } : g))
    try {
      await tracked(id, () => McpConnector.updateGameStatus(id, status, nextRating, completedAt,
        ...(offShortlist || abandon ? [offShortlist ? false : undefined] : []), ...(abandon ? [abandon] : [])))
      if (offShortlist && isPlayNext(prevGame)) showToast(`OFF PLAY NEXT: ${prevGame.title} is now ${status}.`)
      return true
    } catch (err) {
      if (prevGame && isLatestWrite(id, seq)) restoreGame(prevGame)
      const what = prevGame && prevGame.status === status ? 'rating' : 'status'
      showToast(`UPDATE FAILED: ${prevGame?.title || 'game'} — ${what} change undone. ${describeNotionError(err)}`)
      return false
    }
  }

  // Writes the Play Next tick and nothing else. Deliberately outside
  // beginWrite: it is its own field, so it must not stop a failing status
  // write on the same game from rolling back, and its own rollback puts back
  // only the tick. Resolves true when the write landed.
  const setPlayNext = async (id, on) => {
    const game = games.find(g => g.id === id)
    if (!game) return false
    setGames(prev => prev.map(g => g.id === id ? { ...g, playNext: on } : g))
    try {
      // The record it is a change to, with the tick as the opposite of what is
      // asked: an undo runs on a copy of `game` from before the tick came off.
      await tracked(id, () => McpConnector.updateGame(id, { ...game, playNext: on }, { ...game, playNext: !on }))
      return true
    } catch (err) {
      setGames(prev => prev.map(g => g.id === id && g.playNext === on ? { ...g, playNext: !on } : g))
      showToast(`UPDATE FAILED: ${game.title} — Play Next change undone. ${describeNotionError(err)}`)
      return false
    }
  }

  // Why a game was given up. Its own field, like the tick above, with its own rollback.
  const setAbandonReason = async (id, reason) => {
    const game = games.find(g => g.id === id)
    if (!game) return
    const { abandonReason, abandonedAt } = withReason(game, reason)
    const next = { abandonReason, abandonedAt }
    setGames(prev => prev.map(g => g.id === id ? { ...g, ...next } : g))
    try {
      await tracked(id, () => McpConnector.updateGame(id, { ...game, ...next }, game))
    } catch (err) {
      setGames(prev => prev.map(g => g.id === id && g.abandonReason === abandonReason
        ? { ...g, abandonReason: game.abandonReason, abandonedAt: game.abandonedAt } : g))
      showToast(`UPDATE FAILED: ${game.title} — reason change undone. ${describeNotionError(err)}`)
    }
  }

  const handleTogglePlayNext = async (id) => {
    const game = games.find(g => g.id === id)
    // The buttons aren't offered on a blocked game; this is for the paths that might forget.
    if (!game || playNextBlock(game)) return
    // A removed card stays put under the [PLAY NEXT] chip (see pinnedRef).
    pinnedRef.current.ids.add(id)
    const adding = !isPlayNext(game)
    const size = games.filter(isPlayNext).length + 1
    if (!(await setPlayNext(id, adding))) return
    if (!adding) showToast(`OFF PLAY NEXT: ${game.title}`)
    else if (size > PLAY_NEXT_COMFORTABLE) showToast(`⚠ ON PLAY NEXT: ${game.title}. That makes ${size}; it is meant to be a short list.`)
    else showToast(`ON PLAY NEXT: ${game.title}`)
  }

  const handleUndoStart = async (game) => {
    if (await handleUpdateStatus(game.id, 'Backlog', game.rating ?? null)) await setPlayNext(game.id, true)
  }

  const handleDeleteGame = async (id) => {
    const deleted = games.find(g => g.id === id)
    beginWrite(id)
    setGames(prev => prev.filter(g => g.id !== id))
    // Its page goes with it, back to where that was opened from.
    if (pages[pages.length - 1]?.id === id) scrollBackRef.current = pages[pages.length - 1].scroll
    setPages(prev => prev.filter(p => p.id !== id))
    setIsEditorOpen(false)
    setEditingGame(null)
    try {
      await tracked(id, () => McpConnector.deleteGame(id))
      if (deleted) {
        showToast(isLiveNotion
          ? `DELETED: ${deleted.title} — recoverable from Notion's trash for 30 days.`
          : `DELETED: ${deleted.title} (demo data in this browser).`)
      }
    } catch (err) {
      // Put back only the deleted game, where it was — not the whole array.
      if (deleted) {
        setGames(prev => prev.some(g => g.id === id)
          ? prev
          : [...prev, deleted])
      }
      showToast(`DELETE FAILED: ${deleted?.title || 'entry'} is still in your collection. ${describeNotionError(err)}`)
    }
  }

  // Merges a batch of already-written game updates (from the Watchlist's "Refresh
  // Release Dates") into local state by id — the writes themselves already
  // happened in watchlistActions.js via the normal McpConnector.updateGame
  // path, this just avoids a full reload to reflect them.
  const handleApplyGameUpdates = (updatedGames) => {
    updatedGames.forEach(g => writtenAtRef.current.set(g.id, Date.now()))
    setGames(prev => {
      const byId = new Map(updatedGames.map(g => [g.id, g]))
      return prev.map(g => byId.has(g.id) ? { ...g, ...byId.get(g.id) } : g)
    })
  }



  // Games whose status or rating was changed from a card while the
  // current filter/sort/search was active. They stay in the list (showing
  // their new status) until that view changes, even if they no longer match
  // the filters. Without this, marking a card Completed in [PLAYING]
  // removed it instantly and the next card slid up under the finger, so a
  // repeated tap completed it too; found live 2026-12-20, when one tap
  // meant for Norco completed all five Playing games in three seconds.
  const pinnedRef = useRef({ key: null, ids: new Set() })
  const viewKey = JSON.stringify([sortBy, statusFilter, searchQuery, activeTags, activeDevelopers, filterValues])
  if (pinnedRef.current.key !== viewKey) pinnedRef.current = { key: viewKey, ids: new Set() }

  // Ignored games (declined from the Watchlist's New Candidates) are hard-excluded here,
  // so no combination of filters can surface them. Coming Soon games are left out
  // by the RELEASE filter's own default, and can be asked for.
  const beforeDevelopers = useMemo(() => {
    let result = games.filter(g => !isIgnoredStatus(g))
    const passing = new Set(applyFilters(result, filterValues).map(g => g.id))
    result = result.filter(g => passing.has(g.id) || pinnedRef.current.ids.has(g.id))
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(g =>
        (g.title || '').toLowerCase().includes(q) ||
        (g.developer && g.developer.toLowerCase().includes(q)) ||
        (g.tags && g.tags.some(t => t.toLowerCase().includes(q))) ||
        (g.journal && g.journal.toLowerCase().includes(q))
      )
    }
    if (activeTags.length > 0) {
      result = result.filter(g => 
        activeTags.every(t => g.tags.includes(t))
      )
    }
    return result
  }, [games, searchQuery, activeTags, filterValues])
  const baseFilteredGames = useMemo(
    () => (activeDevelopers.length > 0 ? beforeDevelopers.filter(g => activeDevelopers.includes(g.developer)) : beforeDevelopers),
    [beforeDevelopers, activeDevelopers]
  )
  const matchesStatus = (g) => statusFilter === 'All' || (statusFilter === 'Play Next' ? isPlayNext(g) : g.status === statusFilter)

  // Reused across renders to keep an already-visible game's position stable
  // through a live in-place edit (rating a game while sorted by Highest
  // Rated used to snap it to a new spot in the list immediately, moving the
  // card out from under the cursor mid-click — confirmed live: it only
  // showed up with more than one game in the filtered set, since with just
  // one there's nowhere to jump to). Click Deck never re-fetches the whole
  // collection after the initial load (see the "Optimistic UI" note above)
  // — every later `games` change is a local edit to fields already on
  // screen, so re-sorting live is never actually necessary except right
  // after sort/filter itself changes or the matching set changes shape.
  const sortOrderRef = useRef({ key: null, order: [] })

  const filteredGames = useMemo(() => {
    let result = [...baseFilteredGames]

    const key = viewKey
    const pinned = pinnedRef.current.ids

    if (statusFilter === 'Play Next') {
      result = result.filter(g => isPlayNext(g) || pinned.has(g.id))
    } else if (statusFilter !== 'All') {
      result = result.filter(g => g.status === statusFilter || pinned.has(g.id))
    }

    const sortedFresh = [...result]
    if (sortBy === 'timeline') {
      sortedFresh.sort((a, b) => a.year - b.year)
    } else if (sortBy === 'recent') {
      sortedFresh.sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime))
    } else if (sortBy === 'rating') {
      sortedFresh.sort((a, b) => (b.rating || 0) - (a.rating || 0))
    } else if (sortBy === 'steamRating') {
      // Confidence-adjusted (Wilson lower bound), not the raw percentage —
      // see steamReviews.js's steamReviewScore comment for why. A game with
      // no Steam review data sorts last, same "unknown ranks worst" rule
      // Longest/Shortest already use below.
      sortedFresh.sort((a, b) => (steamReviewScore(b) ?? -1) - (steamReviewScore(a) ?? -1))
    } else if (sortBy === 'alpha') {
      sortedFresh.sort((a, b) => a.title.localeCompare(b.title))
    } else if (sortBy === 'longest') {
      // A game with no recorded length sorts last, not first — treating
      // "unknown" as if it were the longest would be misleading.
      sortedFresh.sort((a, b) => (b.lengthHours ?? -1) - (a.lengthHours ?? -1))
    } else if (sortBy === 'shortest') {
      // Same "unknown sorts last" rule, mirrored for ascending order —
      // matches randomWeighting.js's convention of treating a missing value
      // as least-favored rather than excluding it outright.
      sortedFresh.sort((a, b) => (a.lengthHours ?? Infinity) - (b.lengthHours ?? Infinity))
    } else if (sortBy === 'priceAsc') {
      // Cheapest first; no known price sorts last, not first — same
      // "unknown ranks worst" rule as Longest/Shortest/Steam Rating above.
      sortedFresh.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
    } else if (sortBy === 'priceDesc') {
      sortedFresh.sort((a, b) => (b.price ?? -1) - (a.price ?? -1))
    }

    // Same sort/filter as last render: keep every still-matching game's
    // existing position (only its displayed fields update in place), and
    // append anything newly matching (an add, or a status/tag change that
    // brought it into the current filter) in its freshly sorted relative
    // order rather than an arbitrary one. A genuine sort/filter change —
    // different key — always gets a full fresh sort.
    const gameMap = new Map(result.map(g => [g.id, g]))
    const prev = sortOrderRef.current
    let orderedIds
    if (prev.key === key && !STEADY_SORTS.includes(sortBy)) {
      const stillPresent = prev.order.filter(id => gameMap.has(id))
      const knownIds = new Set(stillPresent)
      const freshlyMatched = sortedFresh.filter(g => !knownIds.has(g.id)).map(g => g.id)
      orderedIds = [...stillPresent, ...freshlyMatched]
    } else {
      orderedIds = sortedFresh.map(g => g.id)
    }
    sortOrderRef.current = { key, order: orderedIds }
    return orderedIds.map(id => gameMap.get(id))
  }, [baseFilteredGames, sortBy, statusFilter, viewKey])

  // Coming Soon games stay off the Collection even here, so say how many it leaves out.
  const developerUnreleased = filterValues.release === NO_FILTERS.release
    ? games.filter(g => activeDevelopers.includes(g.developer) && readReleaseStatus(g) === 'Coming Soon').length
    : 0

  // Tapping a developer asks for all of its games, so whatever else was narrowing
  // the list is dropped: from a [BACKLOG] list the finished ones would be missing.
  const clearFilters = () => {
    setSearchQuery('')
    setStatusFilter('All')
    setActiveTags([])
    setActiveDevelopers([])
    setFilterValues(NO_FILTERS)
  }
  const showInCollection = ({ developer, tag, status, era, filters }) => {
    clearFilters()
    if (developer) setActiveDevelopers([developer])
    if (tag) setActiveTags([tag])
    if (status) setStatusFilter(status)
    if (era || filters) setFilterValues({ ...NO_FILTERS, ...(era && { era }), ...filters })
    goTo('collection')
  }
  const showDeveloper = (developer) => showInCollection({ developer })
  const showTag = (tag) => showInCollection({ tag })
  const toggleIn = (set) => (item) => set(prev => (prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]))
  const changedFilters = activeFilters(filterValues)
  const filterCount = changedFilters.length + activeTags.length + activeDevelopers.length
  const query = [
    statusFilter !== 'All' ? statusFilter : null, searchQuery ? `"${searchQuery}"` : null,
    ...activeDevelopers, ...activeTags, ...changedFilters.map(f => f.text)
  ].filter(Boolean)

  const discountedGames = useMemo(() => {
    // Biggest discount first — the deal you'd most regret missing, not
    // whatever order the collection happens to come back in.
    return games.filter(g => g.status === 'Backlog' && g.discountPercent > 0 && isActiveCollectionGame(g))
      .sort((a, b) => b.discountPercent - a.discountPercent)
  }, [games])

  const recentlyReleasedGames = useMemo(() => getRecentlyReleasedGames(games), [games])
  const nextOut = useMemo(() => sortComingSoonSoonestFirst(games.filter(g => readReleaseStatus(g) === 'Coming Soon'))[0], [games])
  const activeGames = useMemo(() => games.filter(isActiveCollectionGame), [games])

  const openPages = pages.filter(p => games.some(g => g.id === p.id))
  const pageGame = openPages.length > 0 ? games.find(g => g.id === openPages[openPages.length - 1].id) : null
  const openEditor = (game) => { setEditingGame(game); setIsEditorOpen(true) }
  const cardActions = {
    onOpen: openGame,
    onEdit: openEditor,
    onUpdateStatus: handleUpdateStatus,
    onSetReason: abandonReady ? setAbandonReason : undefined,
    onPickDeveloper: showDeveloper,
    onPickTag: showTag
  }

  // Whether the Watchlist schema patch has been applied — a database-level
  // property, so if any loaded game carries the key, all of them do. Gates
  // whether the Editor offers the Release Status control at all (see its
  // own comment for why this matters for unpatched-schema safety).
  const watchlistSchemaReady = useMemo(() => games.some(g => g.releaseStatus !== undefined), [games])

  // Same database-level-property check as watchlistSchemaReady above, gating
  // whether the Editor offers the Completed At control at all.
  const completedAtSchemaReady = useMemo(() => games.some(g => g.completedAt !== undefined), [games])

  // Same check for the R2 Length (hrs) field.
  const lengthHoursSchemaReady = useMemo(() => games.some(g => g.lengthHours !== undefined), [games])

  // Same check for Play Next. The local demo has no schema to lack.
  const playNextReady = useMemo(() => !isLiveNotion || games.some(g => g.playNext !== undefined), [games, isLiveNotion])

  // Same check for the Steam Reviews schema patch.
  const reviewSchemaReady = useMemo(() => games.some(g => g.steamReviewPercent !== undefined), [games])

  // The bar at the top stays while the page scrolls under it. What sits below it
  // (the decade buttons, where a jump lands) needs its height, which changes with
  // the width and the mode tag.
  const stickRef = useRef(null)
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !stickRef.current) return
    const bar = stickRef.current
    const root = document.documentElement
    const observer = new ResizeObserver(() => root.style.setProperty('--cd-stick', `${bar.offsetHeight}px`))
    observer.observe(bar)
    return () => { observer.disconnect(); root.style.removeProperty('--cd-stick') }
  }, [])

  const isCollection = isInitialized && view === 'collection' && !pageGame

  return (
    <div className="cd-app-container">
      {/* In this order: Back closes what opened last, and Now is underneath it all. */}
      {view !== 'now' && <BackLayer onBack={() => goTo('now')} />}
      {openPages.map((p, i) => <BackLayer key={`${i}-${p.id}`} onBack={closeGame} />)}
      {/* The sweep of a set changing channel, once per screen. */}
      {isInitialized && <div key={`${view}-${pageGame?.id || ''}`} className="cd-channel-sweep" aria-hidden="true" />}
      <header className="cd-stick" ref={stickRef}>
        <div className="cd-header-top">
          <div className="cd-header-title">
            <img src="/click-deck-logo.svg" alt="" className="cd-logo-icon" />
            <h1>Click Deck</h1>
            {isInitialized && (
              // Live vs demo is otherwise invisible: the demo seeds ten real,
              // plausible games, so nothing on screen says "none of this is in
              // Notion" until someone looks for it there.
              <span
                className={`cd-mode-tag ${isLiveNotion ? 'is-live' : 'is-demo'}`}
                title={isLiveNotion
                  ? 'Reading and writing your Notion database. Your collection lives there, not in this browser.'
                  : 'Local demo: entries are stored only in this browser and never sent to Notion. Connect a token and database in Settings to use your own collection.'}
              >
                {isLiveNotion ? '[NOTION]' : '[DEMO · LOCAL]'}
              </span>
            )}
          </div>
          <div className="cd-actions">
            <button aria-label="Add new game" onClick={() => openEditor(null)}>+<span className="cd-action-word"> ADD</span></button>
            <button aria-label="Random game from backlog" onClick={() => setIsRandomOpen('backlog')}><DiceIcon /><span className="cd-action-word"> RANDOM</span></button>
            <button aria-label="Settings" onClick={() => setIsSettingsOpen(true)}>⚙</button>
            <GuideLink href="/click-deck-guide.html" size={22} className="cd-guide" />
          </div>
        </div>
        {isInitialized && (
          <nav className="cd-nav" aria-label="Places">
            {PLACES.map(([place, name]) => (
              <button key={place} aria-label={`${name} view`} aria-current={view === place ? 'page' : undefined}
                className={view === place ? 'primary' : ''} onClick={() => goTo(place)}>[{name.toUpperCase()}]</button>
            ))}
          </nav>
        )}
      </header>

      {isCollection && <div className="cd-header">
          <div className="cd-header-controls">
            <div className="cd-search-wrap">
              <input
                type="text"
                placeholder="SEARCH..."
                aria-label="Search titles, studios, tags and journal text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape' && searchQuery) { e.stopPropagation(); setSearchQuery('') } }}
                className="cd-search-input-slim"
              />
              {searchQuery && (
                <button type="button" className="cd-search-clear" onClick={() => setSearchQuery('')} aria-label="Clear search">[X]</button>
              )}
            </div>
            <div className="cd-custom-select-container">
              <button
                ref={sortTriggerRef}
                className="cd-sort-select-btn"
                aria-haspopup="menu"
                aria-expanded={isSortMenuOpen}
                onClick={() => (isSortMenuOpen ? setIsSortMenuOpen(false) : openSortMenu())}
                onKeyDown={handleSortTriggerKeyDown}
              >
                {SORT_OPTIONS.find(o => o.value === sortBy)?.label || 'Timeline'}
                <span className="cd-chevron">▼</span>
              </button>
              {isSortMenuOpen && (
                <div className="cd-sort-menu cd-panel" role="menu" ref={sortMenuRef} onKeyDown={handleSortMenuKeyDown}>
                  {['TIME', 'METRICS'].map(group => (
                    <React.Fragment key={group}>
                      <div className="cd-sort-group">--- {group} ---</div>
                      {SORT_OPTIONS.filter(o => o.group === group).map(opt => (
                        <button
                          key={opt.value}
                          role="menuitemradio"
                          aria-checked={sortBy === opt.value}
                          className={`cd-sort-option ${sortBy === opt.value ? 'active' : ''}`}
                          onClick={() => selectSort(opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="cd-list-tools">
            <button type="button" className={`cd-status-chip ${isFilterOpen ? 'active' : ''}`} aria-expanded={isFilterOpen} aria-controls="cd-filters" onClick={() => setIsFilterOpen(o => !o)}>
              FILTERS{filterCount > 0 && ` (${filterCount})`} {isFilterOpen ? '▲' : '▼'}
            </button>
            {[['list', 'LIST'], ['covers', 'COVERS']].map(([key, name]) => (
              <button key={key} type="button" className={`cd-status-chip ${layout === key ? 'active' : ''}`} aria-pressed={layout === key} onClick={() => setLayout(key)}>{name}</button>
            ))}
            <span className="cd-list-count">{filteredGames.length === activeGames.length ? `${activeGames.length} GAMES` : `${filteredGames.length} OF ${activeGames.length}`}</span>
          </div>
        {isFilterOpen && (
          <FilterPanel
            games={filteredGames}
            beforeDevelopers={beforeDevelopers.filter(matchesStatus)}
            values={filterValues}
            onChange={setFilterValues}
            activeTags={activeTags}
            onToggleTag={toggleIn(setActiveTags)}
            activeDevelopers={activeDevelopers}
            onToggleDeveloper={toggleIn(setActiveDevelopers)}
            onExportHtml={() => downloadHtml(filteredGames, query)}
            onExportJson={() => downloadJson(filteredGames)}
          />
        )}

          <div className="cd-status-filters-row">
            {STATUS_FILTERS.filter(s => s !== 'Play Next' || playNextReady).map(s => (
              <button 
                key={s} 
                className={`cd-status-chip ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {s === 'All' ? '[ALL]' : `[${s.toUpperCase()}]`}
                  <span className="cd-status-count">({s === 'All' ? baseFilteredGames.length : baseFilteredGames.filter(g => s === 'Play Next' ? isPlayNext(g) : g.status === s).length})</span>
              </button>
            ))}
          </div>

        {filterCount > 0 && (
          <div className="cd-active-filters-slim">
            {activeDevelopers.map(name => (
              <button key={name} type="button" className="cd-active-tag" onClick={() => toggleIn(setActiveDevelopers)(name)} aria-label={`Stop filtering by ${name}`}>{name} [X]</button>
            ))}
            {developerUnreleased > 0 && (
              <button type="button" className="cd-active-tag" onClick={() => goTo('watchlist')}>+{developerUnreleased} UNRELEASED ON THE WATCHLIST</button>
            )}
            {activeTags.map(tag => (
              <button key={tag} type="button" className="cd-active-tag" onClick={() => toggleIn(setActiveTags)(tag)} aria-label={`Stop filtering by ${tag}`}>{tag} [X]</button>
            ))}
            {changedFilters.map(f => (
              <button key={f.key} type="button" className="cd-active-tag" onClick={() => setFilterValues(v => ({ ...v, [f.key]: NO_FILTERS[f.key] }))} aria-label={`Stop filtering by ${f.text}`}>{f.text} [X]</button>
            ))}
            {filterCount > 1 && <button type="button" className="cd-active-tag cd-clear-all" onClick={clearFilters}>CLEAR ALL</button>}
          </div>
        )}
      </div>}

      {isInitialized && syncError && (
        // Distinct from "0 records found" — a bad token, a revoked integration,
        // or a rate-limit previously looked identical to a genuinely empty
        // collection. Shown as a banner (not a full-view replacement) so any
        // already-loaded data stays visible and usable underneath.
        <div className="cd-sync-error-banner cd-panel" role="alert">
          <span className="cd-sync-error-icon">⚠</span>
          <span className="cd-sync-error-text">
            SYNC FAILED: {describeNotionError(syncError)}
            {games.length > 0 && (
              <span className="cd-sync-error-stale">
                {' '}Showing your collection as last loaded{lastLoadedAt ? ` (${whenLoaded(lastLoadedAt)})` : ''} — it may be out of date.
              </span>
            )}
          </span>
          <span className="cd-sync-error-actions">
            <button type="button" className="cd-btn-icon" onClick={loadGames} disabled={isLoading}>{isLoading ? '[RETRYING...]' : '[RETRY]'}</button>
            {!isTransientNotionError(syncError) && ['auth', 'not_found', 'permission', 'no_token', 'validation'].includes(classifyNotionError(syncError)) && (
              <button type="button" className="cd-btn-icon" onClick={() => setIsSettingsOpen(true)}>[SETTINGS]</button>
            )}
          </span>
        </div>
      )}

      <main className="cd-main">
        {!isInitialized ? (
          <OnboardingWizard onComplete={handleOnboardingComplete} />
        ) : isLoading && games.length === 0 ? (
          <div className="cd-view-transition cd-empty-terminal cd-panel">
            <p className="cd-empty-line blink">&gt; QUERYING DATABASE...</p>
          </div>
        ) : syncError && games.length === 0 ? (
          // Nothing to fall back on — rendering the normal (empty) view here would
          // show "0 RECORDS FOUND", which reads as "your collection is empty"
          // rather than "the sync failed", directly contradicting the banner above.
          null
        ) : (
          <>
          {pageGame && (
            <GamePage
              key={pageGame.id}
              game={pageGame}
              games={games}
              onBack={closeGame}
              onTogglePlayNext={playNextReady ? handleTogglePlayNext : undefined}
              {...cardActions}
            />
          )}
          {/* Kept, hidden, under a game's page: going back finds it as it was. */}
          <div key={view} className="cd-view-transition" hidden={Boolean(pageGame)}>
            {view === 'now' && (
              <NowView
                games={games}
                onOpen={openGame}
                onPickDeveloper={showDeveloper}
                playNext={{
                  isReady: playNextReady,
                  onSet: setPlayNext,
                  onStart: (g) => handleUpdateStatus(g.id, 'Playing', g.rating ?? null),
                  onUndoStart: handleUndoStart,
                  onEdit: openEditor,
                  onPick: () => setIsRandomOpen('playnext'),
                  onBrowse: () => showInCollection({ status: 'Backlog' })
                }}
              >
                <NewsBanners
                  saleCount={isBannerPersistent || !isBannerSnoozed ? discountedGames.length : 0}
                  releasedCount={isReleasePersistent || !isReleaseSnoozed ? recentlyReleasedGames.length : 0}
                  nextOut={isUpcomingPersistent || !isUpcomingSnoozed ? nextOut : undefined}
                  onOpenSales={() => setIsDiscountOpen(true)}
                  onOpenWatchlist={() => goTo('watchlist')}
                  onDismissSales={isBannerPersistent ? undefined : dismissDiscountBanner}
                  onDismissReleases={isReleasePersistent ? undefined : dismissReleaseBanner}
                  onDismissNextOut={isUpcomingPersistent ? undefined : dismissUpcomingBanner}
                />
              </NowView>
            )}
            {view === 'collection' && (layout === 'covers' && filteredGames.length > 0
              ? <CoverGrid games={filteredGames} onOpen={openGame} byYear={sortBy === 'timeline'} />
              : (
                <TimelineView
                  games={filteredGames}
                  compact={isCompact}
                  byYear={sortBy === 'timeline'}
                  emptyContext={{
                    activeCount: baseFilteredGames.length,
                    collectionCount: activeGames.length,
                    comingSoonCount: games.filter(g => readReleaseStatus(g) === 'Coming Soon').length,
                    searchQuery,
                    statusFilter,
                    activeTags,
                    activeDevelopers,
                    activeFilters: changedFilters.map(f => f.text),
                    onClearFilters: clearFilters,
                    onAddGame: () => openEditor(null),
                    onOpenWatchlist: () => goTo('watchlist')
                  }}
                  onTogglePlayNext={playNextReady ? handleTogglePlayNext : undefined}
                  {...cardActions}
                />
              ))}
            {view === 'watchlist' && (
              <WatchlistView
                games={games}
                onOpen={openGame}
                onEdit={openEditor}
                onApplyGameUpdates={handleApplyGameUpdates}
                onAddGame={handleSaveGame}
                onToast={showToast}
                onPickDeveloper={showDeveloper}
              />
            )}
            {view === 'stats' && (
              <div className="cd-timeline-container">
                {/* Coming Soon games have no real price and can't be played, and
                    Ignored games were explicitly declined — both excluded from
                    every stat here, same as Random Game below. */}
                <StatsView games={activeGames} onShow={showInCollection} onPickTag={showTag} onPickDeveloper={showDeveloper} onOpenGame={openGame} onOpenSales={() => setIsDiscountOpen(true)} />
              </div>
            )}
          </div>
          </>
        )}
      </main>

      {isEditorOpen && (
        <GameEditorModal
          game={editingGame}
          onSave={(data) => handleSaveGame(data, { announce: true })}
          onDelete={handleDeleteGame}
          isLiveNotion={isLiveNotion}
          onClose={() => { setIsEditorOpen(false); setEditingGame(null) }}
          onToast={showToast}
          watchlistSchemaReady={watchlistSchemaReady}
          completedAtSchemaReady={completedAtSchemaReady}
          lengthHoursSchemaReady={lengthHoursSchemaReady}
          reviewSchemaReady={reviewSchemaReady}
          playNextReady={playNextReady}
          abandonReady={abandonReady}
        />
      )}

      {isSettingsOpen && (
        <SettingsModal
          onClose={() => setIsSettingsOpen(false)}
          onSaveToken={() => {
            // Credentials may have just been added/changed — re-evaluate whether
            // we're connected and pull fresh data so it takes effect without a reload.
            const initialized = McpConnector.isInitialized()
            setIsLiveNotion(hasLiveNotionConfig())
            setIsInitialized(initialized)
            // Never one database's games under another's name, on screen or in the copy.
            if (!hasLiveNotionConfig()) clearGamesCopy()
            const kept = readGamesCopy()
            setGames(kept?.games || [])
            setLastLoadedAt(kept?.at || null)
            setPages([])
            if (initialized) loadGames()
          }}
          onChange={() => {
            setIsBannerPersistent(isDiscountBannerPersistent())
            setIsReleasePersistent(isReleaseBannerPersistent())
            setIsUpcomingPersistent(isUpcomingBannerPersistent())
            setIsCompact(localStorage.getItem('cd_compact') === 'true')
            setCrtEffect(localStorage.getItem('cd_crt_effect') === 'true')
          }}
          onShowBannerNow={() => setIsBannerSnoozed(false)}
          onShowReleaseBannerNow={() => setIsReleaseSnoozed(false)}
          onShowUpcomingBannerNow={() => setIsUpcomingSnoozed(false)}
        />
      )}

      {isDiscountOpen && (
        <DiscountModal 
          games={discountedGames} 
          onClose={() => setIsDiscountOpen(false)} 
        />
      )}

      {isRandomOpen && (
        <RandomGameModal
          backlogGames={isRandomOpen === 'playnext' ? games.filter(isPlayNext) : games.filter(g => g.status === 'Backlog' && isActiveCollectionGame(g))}
          fromPlayNext={isRandomOpen === 'playnext'}
          allGames={activeGames}
          onOpen={openGame}
          onClose={() => setIsRandomOpen(false)}
          onUpdateStatus={handleUpdateStatus}
          onPickDeveloper={showDeveloper}
        />
      )}

      {/* Always mounted so screen readers announce each new toast. */}
      <div className="cd-toast-stack" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`cd-toast cd-toast-${t.tone}`} onClick={() => dismissToast(t.id)} title="Click to dismiss">
            [{t.msg}]
          </div>
        ))}
      </div>

      {crtEffect && <div className="cd-crt-overlay" aria-hidden="true"></div>}

      <style>{`
        .cd-app-container {
          max-width: 1000px;
          margin: 0 auto;
          padding: 0.75rem 1rem 2rem;
        }
        .cd-stick {
          position: sticky; top: 0; z-index: 50;
          display: flex; flex-direction: column; gap: 0.5rem;
          margin: 0 -1rem 1rem; padding: 0.5rem 1rem;
          border-bottom: 1px solid var(--cd-border-color);
        }
        .cd-header {
          display: flex;
          flex-direction: column;
          gap: 0.8rem;
          margin-bottom: 1.5rem;
          border-bottom: 1px solid var(--cd-border-color);
          padding-bottom: 0.8rem;
        }
        .cd-header-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.5rem;
          margin-bottom: 0;
        }
        .cd-header-title {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .cd-logo-icon {
          width: 36px;
          height: 36px;
        }
        .cd-stick h1 {
          margin: 0;
          white-space: nowrap;
          line-height: 1;
          font-size: 1.5rem;
          letter-spacing: 2px;
        }
        .cd-header-controls {
          display: flex;
          gap: 0.5rem;
          width: 100%;
        }
        .cd-search-input-slim {
          flex: 1;
          font-family: var(--cd-font-terminal);
          font-size: 1rem;
          padding: 0.5rem 0.8rem;
          text-transform: uppercase;
          background: rgba(0, 0, 0, 0.2);
          color: var(--cd-text-primary);
          border: 1px solid var(--cd-border-color);
          outline: none;
        }
        .cd-search-input-slim:focus {
          border-color: var(--cd-accent-cyan);
        }
        .cd-custom-select-container {
          position: relative;
          flex: 1;
          min-width: 0;
          width: auto;
        }
        .cd-sort-select-btn {
          background: var(--cd-bg-dark);
          color: var(--cd-accent-cyan);
          border: 1px solid var(--cd-border-color);
          padding: 0.5rem;
          outline: none;
          font-family: var(--cd-font-terminal);
          font-size: 0.9rem;
          width: 100%;
          text-align: left;
          display: flex;
          justify-content: space-between;
          align-items: center;
          cursor: pointer;
        }
        .cd-sort-menu {
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: var(--cd-bg-panel);
          border: 1px solid var(--cd-accent-cyan);
          z-index: 1000;
          margin-top: 4px;
          padding: 0.5rem;
          display: flex;
          flex-direction: column;
          gap: 0.2rem;
          box-shadow: 0 4px 12px rgba(0,0,0,0.5);
        }
        .cd-sort-group {
          font-size: 0.8rem;
          color: var(--cd-text-muted);
          margin-top: 0.5rem;
          margin-bottom: 0.2rem;
        }
        .cd-sort-group:first-child {
          margin-top: 0;
        }
        .cd-sort-option {
          background: transparent;
          color: var(--cd-text-primary);
          border: none;
          padding: 0.4rem;
          text-align: left;
          font-family: var(--cd-font-terminal);
          font-size: 0.9rem;
          cursor: pointer;
          width: 100%;
        }
        .cd-sort-option:hover {
          background: rgba(0, 229, 255, 0.1);
        }
        .cd-sort-option.active {
          color: var(--cd-accent-cyan);
          background: rgba(0, 229, 255, 0.05);
        }
        .cd-status-filters-row {
          display: flex;
          gap: 0.5rem;
          flex-wrap: wrap;
          margin-top: 0.2rem;
        }
        .cd-status-chip {
          background: transparent;
          border: 1px solid var(--cd-border-color);
          color: var(--cd-text-muted);
          min-height: 40px;
          padding: 0.3rem 0.6rem;
          font-family: var(--cd-font-terminal);
          font-size: 0.85rem;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .cd-status-chip:hover {
          color: var(--cd-accent-cyan);
          border-color: var(--cd-accent-cyan);
        }
        .cd-status-chip.active {
          background: rgba(0, 229, 255, 0.1);
          border-color: var(--cd-accent-cyan);
          color: var(--cd-accent-cyan);
        }
        .cd-status-count {
          margin-left: 0.3rem;
          opacity: 0.6;
        }
        .cd-nav { display: flex; gap: 0.5rem; }
        .cd-nav button { flex: 1 1 auto; min-height: 44px; padding: 0.25rem 0.2rem; font-size: 0.95rem; }
        .cd-nav button.primary { box-shadow: inset 0 -3px 0 var(--cd-accent-amber); }
        .cd-actions { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
        .cd-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-width: 40px; height: 40px; padding: 0 0.6rem; font-size: 0.9rem; }
        .cd-list-tools { display: flex; align-items: center; gap: 0.5rem; }
        .cd-list-count { margin-left: auto; font-size: 0.85rem; color: var(--cd-text-muted); }
        .cd-active-filters-slim {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          align-items: center;
          margin-top: 0.2rem;
        }
        .cd-filter-label {
          font-family: var(--cd-font-terminal);
          color: var(--cd-accent-cyan);
          font-size: 0.8rem;
        }
        .cd-active-tag {
          min-height: 40px;
          font-size: 0.85rem;
          background: var(--cd-accent-cyan-dim);
          border-color: var(--cd-accent-cyan);
          color: var(--cd-accent-cyan);
          padding: 0.2rem 0.6rem;
        }
        @media (max-width: 600px) {
          .cd-action-word { display: none; }
          .cd-header-top { flex-wrap: nowrap; }
          .cd-header-title { flex-wrap: wrap; min-width: 0; }
          .cd-actions { gap: 0.2rem; }
          /* One line you can swipe, not three: the list matters more than its filters. */
          .cd-status-filters-row { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
          .cd-status-chip { flex: none; }
          .cd-actions button { padding: 0; }
          .cd-app-container { padding-top: 0; }
          .cd-stick h1 { font-size: 1.15rem; letter-spacing: 1px; }
          .cd-logo-icon { width: 28px; height: 28px; }
          .cd-mode-tag { display: none; }
          .cd-mode-tag.is-demo { display: inline; }
          .cd-header-controls {
            flex-direction: row;
            flex-wrap: nowrap;
          }
          .cd-search-wrap,
          .cd-custom-select-container {
            flex: 1;
            width: 50%;
            min-width: 0;
          }
          .cd-nav { gap: 4px; }
          .cd-nav button { font-size: 0.8rem; letter-spacing: 0; }
        }
        @media (max-width: 380px) { .cd-logo-icon { display: none; } }
        .cd-toast-stack {
          position: fixed;
          bottom: 20px;
          right: 20px;
          left: auto;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.5rem;
          z-index: 9999;
          pointer-events: none;
          max-width: min(560px, calc(100vw - 40px));
        }
        .cd-toast {
          pointer-events: auto;
          cursor: pointer;
          background: var(--cd-bg-panel);
          border: 1px solid var(--cd-accent-cyan);
          color: var(--cd-accent-cyan);
          padding: 1rem 1.5rem;
          font-family: var(--cd-font-terminal);
          z-index: 9999;
          box-shadow: 0 0 15px rgba(0, 229, 255, 0.2);
          animation: slideIn 0.3s ease-out forwards;
          overflow-wrap: anywhere;
        }
        .cd-toast-warn {
          border-color: var(--cd-accent-amber);
          color: var(--cd-accent-amber);
        }
        .cd-toast-error {
          border-color: #d9381e;
          color: #ff6b4f;
          box-shadow: 0 0 15px rgba(217, 56, 30, 0.25);
        }
        @media (max-width: 600px) {
          .cd-toast-stack { left: 12px; right: 12px; bottom: 12px; max-width: none; align-items: stretch; }
          .cd-toast { padding: 0.75rem 1rem; font-size: 0.85rem; }
        }
        .cd-mode-tag {
          font-family: var(--cd-font-terminal);
          font-size: 0.75rem;
          letter-spacing: 1px;
          margin-left: 0.4rem;
          padding: 0.1rem 0.35rem;
          border: 1px dashed var(--cd-border-color);
          color: var(--cd-text-muted);
          cursor: help;
          align-self: center;
        }
        .cd-mode-tag.is-demo {
          border-color: var(--cd-accent-amber);
          color: var(--cd-accent-amber);
        }
        .cd-search-wrap {
          position: relative;
          flex: 1;
          min-width: 0;
          display: flex;
        }
        .cd-search-wrap .cd-search-input-slim {
          width: 100%;
          padding-right: 2.6rem;
        }
        .cd-search-clear {
          position: absolute;
          right: 0.25rem;
          top: 50%;
          transform: translateY(-50%);
          background: transparent;
          border: none;
          color: var(--cd-text-muted);
          font-size: 0.8rem;
          padding: 0.3rem 0.4rem;
        }
        .cd-search-clear:hover { box-shadow: none; }
        .cd-clear-all {
          background: transparent;
          border-style: dashed;
        }
        .cd-sync-error-stale {
          color: var(--cd-text-muted);
        }
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        
        .cd-sync-error-banner {
          background: rgba(217, 56, 30, 0.1);
          border-color: #d9381e;
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
          gap: 1rem;
        }
        .cd-sync-error-icon {
          font-size: 1.2rem;
          color: #d9381e;
        }
        .cd-sync-error-text {
          font-family: var(--cd-font-terminal);
          color: #d9381e;
          font-size: 0.9rem;
          flex: 1 1 16rem;
          min-width: 0;
        }
        .cd-sync-error-banner { flex-wrap: wrap; }
        .cd-sync-error-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
        @media (max-width: 600px) {
          .cd-sync-error-banner { align-items: flex-start; }
          .cd-sync-error-actions { width: 100%; justify-content: flex-end; }
        }

      `}</style>
    </div>
  )
}
