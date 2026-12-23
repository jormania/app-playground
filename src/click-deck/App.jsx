import React, { useState, useEffect, useMemo, useRef } from 'react'
import { McpConnector } from './lib/mcp-connector'
import { changedGameFields } from './lib/gameDiff'
import { describeNotionError, classifyNotionError, isTransientNotionError } from './lib/notionErrors'
import { steamReviewScore } from './lib/steamReviews'
import { readReleaseStatus, isIgnored as isIgnoredStatus, isActiveCollectionGame } from './lib/releaseStatus'
import { isPlayNext, playNextBlock, losesPlayNext, PLAY_NEXT_COMFORTABLE } from './lib/playNext'
import { TimelineView } from './components/TimelineView'
import { AnalyticsView } from './components/AnalyticsView'
import { StatsView } from './components/StatsView'
import { WatchlistView } from './components/WatchlistView'
import { PlayNextView } from './components/PlayNextView'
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
  getRecentlyReleasedGames, takeUnnudgedRecentlyReleased
} from './lib/releaseTracking'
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

const TOAST_DURATION = { info: 3500, warn: 6000, error: 8000 }
// Most call sites (including the Editor and [W] via onToast) pass a plain
// string, so tone is read from the wording they already use.
function toastToneOf(msg) {
  const s = String(msg || '')
  if (/FAILED|failed|Couldn't|Could not|Error|error/.test(s)) return 'error'
  if (s.startsWith('⚠')) return 'warn'
  return 'info'
}

// Enter/Space on a role="button" element, matching a real <button>.
function activateOnKey(e, fn) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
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
  const [games, setGames] = useState([])
  const [view, setView] = useState('timeline') // 'timeline' | 'analytics' | 'stats' | 'watchlist' | 'playnext'
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isDiscountOpen, setIsDiscountOpen] = useState(false)
  const [isRandomOpen, setIsRandomOpen] = useState(false) // false | 'backlog' | 'playnext' (what to roll from)
  const [editingGame, setEditingGame] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  
  // Analytics filters
  const [activeTags, setActiveTags] = useState([])
  // One developer, matched exactly, set by tapping its name anywhere in the app.
  const [activeDeveloper, setActiveDeveloper] = useState(null)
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

  const [syncError, setSyncError] = useState(null)
  const [lastLoadedAt, setLastLoadedAt] = useState(null)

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
        document.querySelector('.cd-search-input-slim')?.focus()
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
  const loadGames = async () => {
    const seq = ++loadSeqRef.current
    setIsLoading(true)
    try {
      const data = await McpConnector.getGames()
      if (seq !== loadSeqRef.current) return
      setGames(data)
      setSyncError(null)
      setLastLoadedAt(new Date())

      // Compare against prices we've seen before (e.g. after last night's pricing
      // cron ran) and surface any drops — the cron itself has no way to reach an
      // open browser tab, so this is the client-side equivalent of a push.
      // Folded into one toast with the release nudge below when both fire, so
      // neither is lost under the other.
      const notices = []
      const drops = detectPriceDrops(data)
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
          : `🎉 ${freshlyReleased.length} games just released — check [W] to add tags & notes.`)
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

  // Resolves true when the write landed, false when it failed (and has been
  // rolled back and reported). [W]'s add/ignore rely on this: before, a
  // failure was swallowed here and [W] went on to report success and drop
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
      await McpConnector.updateGame(gameData.id, gameData, baseline)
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
        await McpConnector.updateGameCover(gameData.id, gameData.coverUrl)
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
      if (!wasCompleted && isCompleted) completedAt = new Date().toISOString().slice(0, 10)
      else if (wasCompleted && !isCompleted) completedAt = null
    }

    // See resolveRatingOnStatusChange's header comment. GameCard's
    // status-pill buttons always pass the game's own current rating
    // unchanged, so without this a rating set once would linger forever;
    // the star-rating buttons never trigger the clearing branch — they
    // always pass the game's own current status.
    const nextRating = resolveRatingOnStatusChange(prevGame?.status, status, rating)

    const offShortlist = losesPlayNext(prevGame, status)

    // Keep the card where it is for this view (see pinnedRef).
    if (prevGame && prevGame.status !== status) pinnedRef.current.ids.add(id)

    const seq = beginWrite(id)
    setGames(prev => prev.map(g => g.id === id ? { ...g, status, rating: nextRating, ...(completedAt !== undefined ? { completedAt } : {}), ...(offShortlist ? { playNext: false } : {}) } : g))
    try {
      await McpConnector.updateGameStatus(id, status, nextRating, completedAt, ...(offShortlist ? [false] : []))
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
      await McpConnector.updateGame(id, { ...game, playNext: on }, { ...game, playNext: !on })
      return true
    } catch (err) {
      setGames(prev => prev.map(g => g.id === id && g.playNext === on ? { ...g, playNext: !on } : g))
      showToast(`UPDATE FAILED: ${game.title} — Play Next change undone. ${describeNotionError(err)}`)
      return false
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
    setIsEditorOpen(false)
    setEditingGame(null)
    try {
      await McpConnector.deleteGame(id)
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

  // Merges a batch of already-written game updates (from [W]'s "Refresh
  // Release Dates") into local state by id — the writes themselves already
  // happened in watchlistActions.js via the normal McpConnector.updateGame
  // path, this just avoids a full reload to reflect them.
  const handleApplyGameUpdates = (updatedGames) => {
    setGames(prev => {
      const byId = new Map(updatedGames.map(g => [g.id, g]))
      return prev.map(g => byId.has(g.id) ? { ...g, ...byId.get(g.id) } : g)
    })
  }



  // Ignored games (declined from [W]'s New Candidates) are hard-excluded here,
  // upstream of both Timeline and Analytics, so neither view can surface them
  // under any filter combination — unlike Coming Soon, which Analytics is
  // still allowed to optionally include via its own RELEASE: filter.
  const baseFilteredGames = useMemo(() => {
    let result = games.filter(g => !isIgnoredStatus(g))
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(g =>
        (g.title || '').toLowerCase().includes(q) ||
        (g.developer && g.developer.toLowerCase().includes(q)) ||
        (g.tags && g.tags.some(t => t.toLowerCase().includes(q))) ||
        (g.journal && g.journal.toLowerCase().includes(q))
      )
    }
    if (activeDeveloper) result = result.filter(g => g.developer === activeDeveloper)
    if (activeTags.length > 0) {
      result = result.filter(g => 
        activeTags.every(t => g.tags.includes(t))
      )
    }
    return result
  }, [games, searchQuery, activeTags, activeDeveloper])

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
  // Games whose status was changed with the quick-status buttons while the
  // current filter/sort/search was active. They stay in the list (showing
  // their new status) until that view changes, even if they no longer match
  // the status filter. Without this, marking a card Completed in [PLAYING]
  // removed it instantly and the next card slid up under the finger, so a
  // repeated tap completed it too; found live 2026-12-20, when one tap
  // meant for Norco completed all five Playing games in three seconds.
  const pinnedRef = useRef({ key: null, ids: new Set() })

  const filteredGames = useMemo(() => {
    let result = [...baseFilteredGames]

    const key = `${sortBy}|${statusFilter}|${searchQuery}|${activeTags.join(',')}|${activeDeveloper || ''}`
    if (pinnedRef.current.key !== key) pinnedRef.current = { key, ids: new Set() }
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
    if (prev.key === key) {
      const stillPresent = prev.order.filter(id => gameMap.has(id))
      const knownIds = new Set(stillPresent)
      const freshlyMatched = sortedFresh.filter(g => !knownIds.has(g.id)).map(g => g.id)
      orderedIds = [...stillPresent, ...freshlyMatched]
    } else {
      orderedIds = sortedFresh.map(g => g.id)
    }
    sortOrderRef.current = { key, order: orderedIds }
    return orderedIds.map(id => gameMap.get(id))
  }, [baseFilteredGames, sortBy, statusFilter, searchQuery, activeTags, activeDeveloper])

  // Timeline permanently excludes Coming Soon games — no toggle, a hard
  // rule (see project memory "click-deck-watchlist-plan"). [W] is the
  // dedicated home for anything not yet released; Analytics keeps its own
  // independent RELEASE: filter and is deliberately NOT restricted here, so
  // it can still optionally include Coming Soon in its queries.
  const timelineEligibleGames = useMemo(
    () => baseFilteredGames.filter(g => readReleaseStatus(g) !== 'Coming Soon'),
    [baseFilteredGames]
  )
  const timelineGames = useMemo(
    () => filteredGames.filter(g => readReleaseStatus(g) !== 'Coming Soon'),
    [filteredGames]
  )

  // Coming Soon games stay off the Timeline even here, so say how many it leaves out.
  const developerUnreleased = activeDeveloper
    ? games.filter(g => g.developer === activeDeveloper && readReleaseStatus(g) === 'Coming Soon').length
    : 0

  // Tapping a developer asks for all of its games, so whatever else was narrowing
  // the list is dropped: from a [BACKLOG] list the finished ones would be missing.
  const showDeveloper = (name) => {
    setActiveDeveloper(name)
    setSearchQuery('')
    setStatusFilter('All')
    setActiveTags([])
    setIsRandomOpen(false)
    setView('timeline')
    window.scrollTo(0, 0)
  }

  const discountedGames = useMemo(() => {
    // Biggest discount first — the deal you'd most regret missing, not
    // whatever order the collection happens to come back in.
    return games.filter(g => g.status === 'Backlog' && g.discountPercent > 0 && isActiveCollectionGame(g))
      .sort((a, b) => b.discountPercent - a.discountPercent)
  }, [games])

  const recentlyReleasedGames = useMemo(() => getRecentlyReleasedGames(games), [games])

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

  return (
    <div className="cd-app-container">
      <header className="cd-header">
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
            <GuideLink href="/click-deck-guide.html" size={22} className="cd-guide" />
          </div>
          <nav className="cd-nav">
            <button aria-label="Timeline view" className={view === 'timeline' ? 'primary' : ''} onClick={() => setView('timeline')}>[T]</button>
            <button aria-label="Analytics view" className={view === 'analytics' ? 'primary' : ''} onClick={() => setView('analytics')}>[A]</button>
            <button aria-label="Play Next view" className={view === 'playnext' ? 'primary' : ''} onClick={() => setView('playnext')}>[P]</button>
            <button aria-label="Watchlist view" className={view === 'watchlist' ? 'primary' : ''} onClick={() => setView('watchlist')}>[W]</button>
            <button aria-label="Add new game" onClick={() => { setEditingGame(null); setIsEditorOpen(true) }}>+</button>
            <button aria-label="Random game from backlog" onClick={() => setIsRandomOpen('backlog')}>[R]</button>
            <button aria-label="Stats view" className={view === 'stats' ? 'primary' : ''} onClick={() => setView('stats')}>[S]</button>
            <button aria-label="Settings" onClick={() => setIsSettingsOpen(true)}>⚙</button>
          </nav>
        </div>

        {isInitialized && (view === 'timeline' || view === 'analytics') && (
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
            {view === 'timeline' && (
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
            )}
          </div>
        )}

        {isInitialized && view === 'timeline' && (
          <div className="cd-status-filters-row">
            {STATUS_FILTERS.filter(s => s !== 'Play Next' || playNextReady).map(s => (
              <button 
                key={s} 
                className={`cd-status-chip ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {s === 'All' ? '[ALL]' : `[${s.toUpperCase()}]`}
                  <span className="cd-status-count">({s === 'All' ? timelineEligibleGames.length : timelineEligibleGames.filter(g => s === 'Play Next' ? isPlayNext(g) : g.status === s).length})</span>
              </button>
            ))}
          </div>
        )}
        
        {isInitialized && activeDeveloper && (view === 'timeline' || view === 'analytics') && (
          <div className="cd-active-filters-slim">
            <span className="cd-filter-label">DEVELOPER:</span>
            <button type="button" className="cd-active-tag cd-active-developer" onClick={() => setActiveDeveloper(null)} aria-label={`Stop filtering by ${activeDeveloper}`}>
              {activeDeveloper} [X]
            </button>
            {view === 'timeline' && developerUnreleased > 0 && (
              <button type="button" className="cd-active-tag cd-active-developer" onClick={() => setView('watchlist')}>+{developerUnreleased} UNRELEASED ON [W]</button>
            )}
          </div>
        )}

        {isInitialized && activeTags.length > 0 && (
          <div className="cd-active-filters-slim">
            <span className="cd-filter-label">ACTIVE_TAGS:</span>
            {activeTags.map(tag => (
              <button key={tag} className="cd-active-tag" onClick={() => setActiveTags(activeTags.filter(t => t !== tag))}>
                {tag} [X]
              </button>
            ))}
            {activeTags.length > 1 && (
              <button className="cd-active-tag cd-clear-all" onClick={() => setActiveTags([])}>CLEAR ALL</button>
            )}
          </div>
        )}
      </header>

      {discountedGames.length > 0 && (isBannerPersistent || !isBannerSnoozed) && view === 'timeline' && (
        <div className="cd-discount-banner">
          <span className="cd-banner-icon">🔥</span>
          <span className="cd-banner-text" onClick={() => setIsDiscountOpen(true)}>
            {discountedGames.length} {discountedGames.length === 1 ? 'BACKLOG GAME' : 'BACKLOG GAMES'} ON SALE!
          </span>
          <span className="cd-banner-cta" role="button" tabIndex={0} onClick={() => setIsDiscountOpen(true)} onKeyDown={(e) => activateOnKey(e, () => setIsDiscountOpen(true))}>[VIEW]</span>
          {/* Nothing to dismiss in persistent mode — hiding this avoids a button
              that would appear to do nothing (the banner just reappears). */}
          {!isBannerPersistent && (
            <button
              type="button"
              className="cd-banner-dismiss"
              onClick={(e) => { e.stopPropagation(); dismissDiscountBanner() }}
              aria-label="Dismiss for 24 hours"
            >
              [X]
            </button>
          )}
        </div>
      )}

      {recentlyReleasedGames.length > 0 && (isReleasePersistent || !isReleaseSnoozed) && view === 'timeline' && (
        <div className="cd-release-banner">
          <span className="cd-banner-icon">🎉</span>
          <span className="cd-banner-text cd-release-banner-text" onClick={() => setView('watchlist')}>
            {recentlyReleasedGames.length} {recentlyReleasedGames.length === 1 ? 'GAME' : 'GAMES'} JUST RELEASED!
          </span>
          <span className="cd-banner-cta cd-release-banner-cta" role="button" tabIndex={0} onClick={() => setView('watchlist')} onKeyDown={(e) => activateOnKey(e, () => setView('watchlist'))}>[VIEW]</span>
          {!isReleasePersistent && (
            <button
              type="button"
              className="cd-banner-dismiss cd-release-banner-dismiss"
              onClick={(e) => { e.stopPropagation(); dismissReleaseBanner() }}
              aria-label="Dismiss for 24 hours"
            >
              [X]
            </button>
          )}
        </div>
      )}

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
                {' '}Showing your collection as last loaded{lastLoadedAt ? ` (${lastLoadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''} — it may be out of date.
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
          <div key={view} className="cd-view-transition">
            {view === 'timeline' && (
              <div className="cd-timeline-container">
                <TimelineView
                  games={timelineGames}
                  emptyContext={{
                    activeCount: timelineEligibleGames.length,
                    collectionCount: games.filter(isActiveCollectionGame).length,
                    comingSoonCount: games.filter(g => readReleaseStatus(g) === 'Coming Soon').length,
                    searchQuery,
                    statusFilter,
                    activeTags,
                    activeDeveloper,
                    onClearFilters: () => { setSearchQuery(''); setStatusFilter('All'); setActiveTags([]); setActiveDeveloper(null) },
                    onAddGame: () => { setEditingGame(null); setIsEditorOpen(true) },
                    onOpenWatchlist: () => setView('watchlist')
                  }}
                  onEdit={(g) => { setEditingGame(g); setIsEditorOpen(true) }}
                  onUpdateStatus={handleUpdateStatus}
                  onTogglePlayNext={playNextReady ? handleTogglePlayNext : undefined}
                  onPickDeveloper={showDeveloper}
                />
              </div>
            )}
            {view === 'analytics' && (
              <AnalyticsView
                filteredGames={filteredGames}
                totalCount={games.filter(g => !isIgnoredStatus(g)).length}
                carriedFilters={{ statusFilter, searchQuery, activeDeveloper }}
                onClearCarried={() => { setStatusFilter('All'); setSearchQuery(''); setActiveDeveloper(null) }}
                activeTags={activeTags}
                setActiveTags={setActiveTags}
              />
            )}
            {view === 'playnext' && (
              <PlayNextView
                games={games}
                isReady={playNextReady}
                onSet={setPlayNext}
                onStart={(g) => handleUpdateStatus(g.id, 'Playing', g.rating ?? null)}
                onUndoStart={handleUndoStart}
                onEdit={(g) => { setEditingGame(g); setIsEditorOpen(true) }}
                onPick={() => setIsRandomOpen('playnext')}
                onBrowse={() => { setActiveDeveloper(null); setStatusFilter('Backlog'); setView('timeline') }}
              />
            )}
            {view === 'watchlist' && (
              <WatchlistView
                games={games}
                onEdit={(g) => { setEditingGame(g); setIsEditorOpen(true) }}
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
                <StatsView games={games.filter(isActiveCollectionGame)} watchlistGames={games} onPickDeveloper={showDeveloper} />
              </div>
            )}
          </div>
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
            if (initialized) {
              loadGames()
            } else {
              setGames([])
            }
          }}
          onChange={() => {
            setIsBannerPersistent(isDiscountBannerPersistent())
            setIsReleasePersistent(isReleaseBannerPersistent())
            setCrtEffect(localStorage.getItem('cd_crt_effect') === 'true')
          }}
          onShowBannerNow={() => setIsBannerSnoozed(false)}
          onShowReleaseBannerNow={() => setIsReleaseSnoozed(false)}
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
          allGames={games.filter(isActiveCollectionGame)}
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
          padding: 2rem 1rem;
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
          margin-bottom: 1rem;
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
        .cd-header h1 {
          margin: 0;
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
          font-size: 0.75rem;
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
          padding: 0.3rem 0.6rem;
          font-family: var(--cd-font-terminal);
          font-size: 0.8rem;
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
        .cd-nav {
          display: flex;
          gap: 0.5rem;
          align-items: center;
        }
        .cd-nav button {
          padding: 0.3rem 0.5rem;
          font-size: 0.8rem;
        }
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
          font-size: 0.7rem;
          background: var(--cd-accent-cyan-dim);
          border-color: var(--cd-accent-cyan);
          color: var(--cd-accent-cyan);
          padding: 0.2rem 0.4rem;
        }
        .cd-active-developer { min-height: 40px; font-size: 0.8rem; padding: 0.2rem 0.6rem; }
        @media (max-width: 600px) {
          .cd-header-top {
            flex-direction: column;
            align-items: stretch;
          }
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
          /* Eight buttons share one row, down to a 320px screen. */
          .cd-nav {
            width: 100%;
            gap: 4px;
          }
          .cd-nav button {
            flex: 1 1 0;
            min-width: 0;
            min-height: 40px;
            padding: 0.25rem 0;
            font-size: 1rem;
          }
        }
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
          font-size: 0.7rem;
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

        .cd-discount-banner {
          background: linear-gradient(90deg, rgba(76, 107, 34, 0.8), rgba(0, 0, 0, 0.6));
          border: 1px solid #a4d007;
          padding: 0.5rem 1rem;
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
          gap: 1rem;
          transition: all 0.2s ease;
          animation: pulseBanner 2s infinite alternate;
        }
        .cd-banner-text, .cd-banner-cta {
          cursor: pointer;
        }
        .cd-banner-dismiss {
          background: transparent;
          border: 1px solid transparent;
          color: #a4d007;
          font-family: var(--cd-font-terminal);
          font-size: 0.8rem;
          padding: 0.1rem 0.4rem;
          opacity: 0.7;
        }
        .cd-banner-dismiss:hover {
          opacity: 1;
          border-color: #a4d007;
          color: #a4d007;
          box-shadow: none;
        }
        .cd-discount-banner:hover {
          background: linear-gradient(90deg, rgba(76, 107, 34, 1), rgba(0, 0, 0, 0.8));
          box-shadow: 0 0 15px rgba(164, 208, 7, 0.3);
          transform: translateY(-2px);
        }
        .cd-banner-icon {
          font-size: 1.2rem;
        }
        .cd-banner-text {
          font-family: var(--cd-font-terminal);
          color: #a4d007;
          font-weight: bold;
          font-size: 1rem;
          letter-spacing: 1px;
          flex: 1;
        }
        .cd-banner-cta {
          font-family: var(--cd-font-terminal);
          color: #a4d007;
          font-size: 0.8rem;
          border-bottom: 1px dashed #a4d007;
        }
        @media (max-width: 600px) {
          .cd-discount-banner {
            gap: 0.5rem;
            padding: 0.5rem 0.75rem;
          }
          .cd-banner-icon {
            font-size: 1rem;
          }
          .cd-banner-text {
            font-size: 0.75rem;
            letter-spacing: 0.5px;
          }
          .cd-banner-cta {
            font-size: 0.7rem;
          }
        }

        @keyframes pulseBanner {
          0% { box-shadow: 0 0 5px rgba(164, 208, 7, 0.1); }
          100% { box-shadow: 0 0 15px rgba(164, 208, 7, 0.4); }
        }

        /* Release banner — same structure/animation as the discount banner
           above, but its own accent color and icon (🎉 vs 🔥) so the two are
           never visually confused, per feedback: "keep these 2 in sync from
           a styling perspective but use different SVGs and colours." */
        .cd-release-banner {
          background: linear-gradient(90deg, rgba(0, 229, 255, 0.25), rgba(0, 0, 0, 0.6));
          border: 1px solid var(--cd-accent-cyan);
          padding: 0.5rem 1rem;
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
          gap: 1rem;
          transition: all 0.2s ease;
          animation: pulseReleaseBanner 2s infinite alternate;
        }
        .cd-release-banner:hover {
          background: linear-gradient(90deg, rgba(0, 229, 255, 0.4), rgba(0, 0, 0, 0.8));
          box-shadow: 0 0 15px var(--cd-accent-cyan-glow);
          transform: translateY(-2px);
        }
        .cd-release-banner-text, .cd-release-banner-cta {
          color: var(--cd-accent-cyan);
        }
        .cd-release-banner-text {
          font-family: var(--cd-font-terminal);
          font-weight: bold;
          font-size: 1rem;
          letter-spacing: 1px;
          flex: 1;
          cursor: pointer;
        }
        .cd-release-banner-cta {
          font-family: var(--cd-font-terminal);
          font-size: 0.8rem;
          border-bottom: 1px dashed var(--cd-accent-cyan);
          cursor: pointer;
        }
        .cd-release-banner-dismiss {
          color: var(--cd-accent-cyan);
        }
        .cd-release-banner-dismiss:hover {
          border-color: var(--cd-accent-cyan);
          color: var(--cd-accent-cyan);
        }
        @keyframes pulseReleaseBanner {
          0% { box-shadow: 0 0 5px rgba(0, 229, 255, 0.1); }
          100% { box-shadow: 0 0 15px rgba(0, 229, 255, 0.4); }
        }
        @media (max-width: 600px) {
          .cd-release-banner {
            gap: 0.5rem;
            padding: 0.5rem 0.75rem;
          }
          .cd-release-banner-text {
            font-size: 0.75rem;
            letter-spacing: 0.5px;
          }
          .cd-release-banner-cta {
            font-size: 0.7rem;
          }
        }
      `}</style>
    </div>
  )
}
