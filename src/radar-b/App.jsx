import { isClosed } from '../shared/findings.js'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { shareNative } from '../shared/share.js'
import { useFullscreenOnTap } from '../shared/useFullscreenOnTap'
import { dedupe, markSeen } from './dedupe.js'
import { isIdea, isNonEvent } from './model.js'
import { dayHeading, dayKey, isPast, poolFreshnessDays, relativeDays, startOfDay, closesIn, CLOSING_NOTE_DAYS } from './dates.js'
import { buildStream, facets, emptyFilters, hasActiveFilters, toBrief, VIEWS, viewLabel, countsInView, matchesFilters, passesIntake, inView } from './search.js'
import { toSnapshot, diff, changeSignature, undismissedChanges } from './changes.js'
import { signalLabel } from './signals.js'
import { connectionState, relativeAge, nextFetchedAt } from './freshness.js'
import { EventCard } from './EventCard.jsx'
import { useBackToClose } from '../shared/useBackToClose'
import { neighbours } from '../shared/useSwipePager'
import { EventDetail } from './EventDetail.jsx'
import { FilterSheet } from './FilterSheet.jsx'
import { SaveSheet } from './SaveSheet.jsx'
import { SettingsModal } from './SettingsModal.jsx'
import { Changes } from './Changes.jsx'
import { FirstRunHint } from './FirstRunHint.jsx'
import { CheckSheet } from './CheckSheet.jsx'
import { RadarIcon, UndoIcon, RefreshIcon, BeeMark } from './icons.jsx'
import { useT, LangProvider } from './i18n.js'
import { Masthead } from '../city/Masthead.jsx'
import { Bar } from '../city/Bar.jsx'
import { WeekStrip } from '../city/WeekStrip.jsx'
import { KindRow } from '../city/KindRow.jsx'
import { FilterLine } from '../city/Sheet.jsx'
import { DayHead, Elsewhere } from '../city/DayHead.jsx'
import { Notice, useNotices } from '../city/Notice.jsx'
import { CardsIcon, RowsIcon } from '../city/icons.jsx'
import { NothingOpen, useWide } from '../city/Wide.jsx'
import { useDays } from '../city/useDays.js'
import { kindsIn } from '../city/kinds.js'
import { clearHandoff, takeHandoff } from '../city/handoff.js'
import { KeptFold } from '../city/Fold.jsx'
import { countByDay, findIn, publish, readLedger } from '../city/ledger.js'
import { setShared, useSharedSettings } from '../city/settings.js'
import { words } from '../city/words.js'
import { withPlanDays } from '../city/plans.js'
import { plansByDay, toLedger, weekAhead } from './week.js'
import { areaName } from './areas.js'
import { useNotice } from '../shared/notice'
import { addedSince, currentRun, endRun, getLink, RUN_MINUTES, startRun } from './run.js'
import {
  getClient, isLive, loadPrefs, savePrefs, loadLocal, saveLocal, stampFirstSeen,
  readCache, writeCache,
  loadChangesSnapshot, saveChangesSnapshot, loadLastChanges, saveLastChanges,
  loadDismissedChanges, saveDismissedChanges,
} from './store.js'

/** Radar rows and Wanderlist rows go into ONE pool and are deduped together —
 *  see the long comment where this used to live inline, kept below at its call
 *  site. Pulled out to a plain function so `load()` can compute the SAME pool
 *  the diff runs against, without waiting for a render. */
function poolFrom(data) {
  return markSeen(dedupe([...data.events, ...data.saved])).filter((e) => e.radarId)
}

function RadarB({ prefs, setPrefs }) {
  const t = useT()
  const [local, setLocal] = useState(loadLocal)
  const [data, setData] = useState(() => readCache() ?? { events: [], saved: [], suggested: null })
  // load() reads the latest data without being re-created on every change.
  const dataRef = useRef(data)
  dataRef.current = data
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  const [lastResult, setLastResult] = useState(null) // null until a refresh finishes this session
  const [now, setNow] = useState(() => new Date())

  // What came along from Marquee or Wanderlist: a day, a kind, a search, one event (src/city/handoff.js).
  const [arrived] = useState(takeHandoff)
  const [goTo, setGoTo] = useState(arrived?.day ?? null) // a day to scroll to once the list has it
  const [goToEvent, setGoToEvent] = useState(arrived?.event ?? null)
  useEffect(clearHandoff, [])
  const [filters, setFilters] = useState(() => ({ ...emptyFilters(), query: arrived?.find ?? '', categories: arrived?.kind ? [arrived.kind] : [] }))
  const [searching, setSearching] = useState(Boolean(arrived?.find))
  const [showFilters, setShowFilters] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showCheck, setShowCheck] = useState(false)
  const [run, setRun] = useState(currentRun)
  const [open, setOpen] = useState(null)     // the event whose detail is showing
  // The stream's order when the detail opened (ids), for its Previous/Next. Frozen:
  // hiding or saving one mustn't shift the way forward (src/shared/useSwipePager).
  const [openOrder, setOpenOrder] = useState([])
  const [saving, setSaving] = useState(null) // the event being saved
  const { notice: toast, say, drop: dropToast } = useNotice()   // { text, undo?: () => void }
  const [changesResult, setChangesResult] = useState(loadLastChanges)
  const [dismissedChangeKeys, setDismissedChangeKeys] = useState(loadDismissedChanges)

  // ── Theme ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const root = document.documentElement
    if (prefs.theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', prefs.theme)
  }, [prefs.theme])

  useEffect(() => { savePrefs(prefs) }, [prefs])

  // Keep the document's own language attribute in step, so assistive tech
  // announces the UI in the right voice and the browser stops offering to
  // translate a page that's already in the reader's language.
  useEffect(() => { document.documentElement.lang = prefs.lang }, [prefs.lang])

  // Full screen on tap, only when asked for in Settings. Turning it off also leaves
  // full screen at once, so the page is a normal page again without a reload.
  useFullscreenOnTap(prefs.fullscreen === true)
  useEffect(() => { saveLocal(local) }, [local])

  // ── Load ────────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const client = getClient()
    const savedBefore = dataRef.current.saved
    // What the refresh achieved, for the manual refresh's own toast: how many
    // sources failed (0–3) and how many events the Radar now holds.
    let outcome = { failed: 3, events: 0 }
    try {
      // Each source settles independently, so one failing never takes the others
      // down. A source that isn't configured already answers empty on its own (see
      // notionClient.js); a REJECTION here is a real failure — offline, Notion
      // down — and must keep what was last loaded. Falling back to [] used to
      // blank the stream, overwrite the cache, report every event as removed in
      // "What's new", and (with Wanderlist unread) drop every "in Wanderlist"
      // flag, so a swipe could save a duplicate.
      const [events, saved, suggested] = await Promise.allSettled([
        client.listEvents(),
        client.listSaved(),
        client.getSuggested(),
      ])
      const failed = [events, saved, suggested].filter((r) => r.status === 'rejected')
      const prev = dataRef.current
      const ok = { events: events.status === 'fulfilled', saved: saved.status === 'fulfilled', suggested: suggested.status === 'fulfilled' }
      const next = {
        events: ok.events ? events.value : prev.events,
        // Kept in Wanderlist while this was read, it is not in what was read yet.
        saved: ok.saved ? [...saved.value, ...prev.saved.filter((e) => !savedBefore.includes(e) && !saved.value.some((v) => v.id === e.id))] : prev.saved,
        suggested: ok.suggested ? suggested.value : prev.suggested,
        // When each source was last actually READ (freshness.js). A failed source
        // keeps its old time, so the cache never claims to be newer than it is.
        fetchedAt: nextFetchedAt(prev, ok, Date.now()),
      }
      setLastResult(failed.length === 0 ? 'ok' : failed.length === 3 ? 'failed' : 'partial')
      outcome = { failed: failed.length, events: poolFrom(next).length }
      // Nothing read: the cache already holds exactly this; rewriting it would
      // only move its timestamp.
      if (failed.length < 3) {
        setData(next)
        writeCache(next)
      }
      if (failed.length) setError({ key: 'app.refreshFailed', vars: { error: failed[0].reason?.message ?? '' } })
      // A diff against data that failed to load would be fiction — leave the last
      // "What's new" standing until a refresh that actually read Radar and Wanderlist.
      if (events.status === 'rejected' || saved.status === 'rejected') return outcome

      // "What's new" — see changes.js. Computed here, once per actual refresh,
      // rather than reactively off `pool`: saving or dismissing an event changes
      // `data` too, and neither is news the way a genuinely new Radar row is.
      const current = toSnapshot(poolFrom(next), new Date().toISOString())
      const previous = loadChangesSnapshot()
      const result = diff(previous, current)
      setChangesResult(result)
      saveLastChanges(result)
      saveChangesSnapshot(current)
      // A fresh refresh's diff is, by definition, un-dismissed — the previous
      // dismissal was recorded against the last diff's entries, which this one
      // has already superseded.
      setDismissedChangeKeys([])
      saveDismissedChanges([])
    } catch (err) {
      setLastResult('failed')
      setError(err.message)
    } finally {
      setLoading(false)
      setNow(new Date())
    }
    return outcome
  }, [])

  useEffect(() => { load() }, [load])

  // The device's own word on the network. Going offline keeps everything on
  // screen and says so; coming back reads Notion again straight away.
  useEffect(() => {
    const onOnline = () => { setOnline(true); load() }
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [load])

  // Refetch when the tab comes back into focus — this is what catches a Radar
  // refresh that happened while the app sat in the background, e.g. a
  // /recommend in Bucharest run in another window. Throttled to once a minute.
  useEffect(() => {
    let last = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      setNow(new Date())
      if (Date.now() - last < 60_000) return
      last = Date.now()
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  // ── The pool ────────────────────────────────────────────────────────────
  // Radar rows and Wanderlist rows go into ONE pool and are deduped together, so
  // an event you already saved is recognised as the same event rather than
  // appearing twice — and shows as "in your Wanderlist" instead of being offered
  // for saving again.
  //
  // The filter after dedupe is what keeps that cross-reference from becoming an
  // import: a Wanderlist row that matches a Radar row merges into ONE record
  // carrying both ids (mergeCluster's `radarId`) — that one still shows here,
  // now flagged "in your Wanderlist". A Wanderlist row that matches NOTHING —
  // kept from Marquee, or anywhere else Radar itself never surfaced — merges
  // into its own standalone record with `radarId: null`, and that one is
  // dropped here. Radar-B's calendar stays what Radar found; Wanderlist is
  // consulted for cross-reference, not treated as a second source of events.
  const pool = useMemo(() => poolFrom(data), [data])

  useEffect(() => {
    if (!pool.length) return
    setLocal((l) => stampFirstSeen(l, pool.map((e) => e.id)))
  }, [pool])

  const seenIds = useMemo(() => new Set(local.seen), [local.seen])
  const dismissed = useMemo(() => new Set(local.dismissed), [local.dismissed])

  // What is in Wanderlist has been decided on, so it is folded under a line of its own, and every number
  // here counts only what hasn't. A search looks through everything and folds nothing.
  const foldKept = !filters.query.trim()
  const stream = useMemo(
    () => buildStream(pool, { view: prefs.view, filters, now, intake: prefs.intake, dismissed, seenIds, firstSeen: local.firstSeen, foldKept }),
    [foldKept, pool, prefs.view, filters, now, prefs.intake, dismissed, seenIds, local.firstSeen],
  )

  const inScope = useCallback(
    (e) => !dismissed.has(e.id) && !(foldKept && e.saved) && inView(e, prefs.view, now, { seenIds, firstSeen: local.firstSeen }),
    [foldKept, dismissed, prefs.view, now, seenIds, local.firstSeen],
  )
  const allFacets = useMemo(() => facets(pool, now, prefs.intake, filters, inScope), [pool, now, prefs.intake, filters, inScope])
  const kinds = useMemo(
    () => kindsIn(pool.filter((e) => passesIntake(e, prefs.intake) && !isPast(e, now) && inScope(e) && matchesFilters(e, { ...filters, categories: [] })), (e) => e.category),
    [pool, now, prefs.intake, filters, inScope],
  )

  // What each intake toggle is currently hiding, so Settings can state it rather
  // than leaving you to guess why the stream looks thin.
  const hiddenCounts = useMemo(() => {
    const count = (fn) => pool.filter(fn).length
    return {
      hideAttended: count(isClosed),
      hideDismissed: count((e) => e.dismissed),
      hideIdeas: count((e) => isIdea(e)),
      hideNonEvents: count((e) => isNonEvent(e)),
    }
  }, [pool])

  // Per-lens counts, so the bar shows where things actually are before you tap.
  const counts = useMemo(() => {
    const out = {}
    for (const view of VIEWS) {
      out[view] = pool.filter((e) =>
        passesIntake(e, prefs.intake)
        && !dismissed.has(e.id)
        && !(foldKept && e.saved)
        // Upcoming only: a timed event that started earlier today stays reachable
        // under Today but is no longer something the count should promise.
        && countsInView(e, view, now, { seenIds, firstSeen: local.firstSeen })
        && matchesFilters(e, filters),
      ).length
    }
    return out
  }, [foldKept, pool, now, prefs.intake, dismissed, seenIds, local.firstSeen, filters])

  // ── The week, and what the other two apps know about it ─────────────────
  const demo = !isLive()
  const plans = useMemo(() => plansByDay(data.saved), [data.saved])
  const plansOn = useCallback((day) => plans.get(day) ?? [], [plans])
  const marquee = useMemo(() => readLedger('marquee', { demo }), [demo])
  const marqueeByDay = useMemo(
    () => countByDay(filters.categories.length ? marquee.filter((i) => filters.categories.includes(i.kind)) : marquee),
    [marquee, filters.categories],
  )
  useEffect(() => {
    if (!pool.length) return
    publish('radar', toLedger(pool.filter((e) => passesIntake(e, prefs.intake) && !dismissed.has(e.id)), now), { demo, now })
  }, [pool, prefs.intake, dismissed, now, demo])
  // A day with only a plan is in the list too, unless you are searching or there is no list at all.
  const planDays = prefs.view === 'ahead' && !filters.query.trim() && stream.total + stream.kept > 0
  const week = useMemo(
    () => weekAhead(pool, { filters, now, intake: prefs.intake, dismissed, t, lang: prefs.lang, plans, planDays: prefs.view !== 'ahead' || planDays, foldKept }),
    [foldKept, pool, filters, now, prefs.intake, prefs.view, dismissed, t, prefs.lang, plans, planDays],
  )
  const shownDays = useMemo(
    () => (planDays ? withPlanDays(stream.days, week.map((d) => d.date), plans, (d) => d.key, (key) => ({ key, events: [], kept: [] })) : stream.days),
    [planDays, stream, week, plans],
  )
  const days = useDays({ on: prefs.view === 'ahead', changed: shownDays })
  function pickDay(date) {
    if (prefs.view === 'ahead') { days.go(date); return }
    setPrefs((p) => ({ ...p, view: 'ahead' }))
    setGoTo(date)
  }
  // A day asked for before its list was drawn: from another app, or from another part of this one.
  useEffect(() => {
    if (!goTo || prefs.view !== 'ahead' || (loading && !stream.days.length)) return
    days.go(goTo, { instant: true })
    setGoTo(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the list has been drawn
  }, [goTo, prefs.view, stream, loading])
  useEffect(() => {
    if (!goToEvent || (loading && !pool.length)) return
    const event = pool.find((e) => e.id === goToEvent)
    if (event) openEvent(event)
    if (event || !loading) setGoToEvent(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the pool has it
  }, [goToEvent, pool, loading])
  useSharedSettings('radar', () => setPrefs(loadPrefs()))
  const today = dayKey(startOfDay(now))
  const context = { day: days.active && days.active > today ? days.active : null, kind: filters.categories.length === 1 ? filters.categories[0] : null }

  // ── Filter feedback ─────────────────────────────────────────────────────
  // What's narrowing the stream, said in one line, so an empty or thin lens is
  // explained where you're looking rather than inside a closed sheet.
  const filtersOn = hasActiveFilters(filters)
  // The kind is on its own row, in sight, so the funnel doesn't count it.
  const filterCount = (filters.categories.length > 1 ? 1 : 0) + filters.when.length + filters.areas.length + filters.signals.length + (filters.maxCost != null ? 1 : 0)
  const searchOn = Boolean(filters.query.trim())
  const filterParts = [
    ...(filters.categories.length > 1 ? filters.categories.map((k) => words(prefs.lang)(k)) : []),
    ...filters.when.map((w) => t(`when.${w}`)),
    ...filters.areas.map((a) => areaName(a, t)),
    ...filters.signals.map((x) => signalLabel(x, t)),
    filters.maxCost === 0 ? t('filters.free') : filters.maxCost ? t('filters.maxCost', { n: filters.maxCost }) : null,
  ].filter(Boolean)
  // Clearing is one tap and the filters took several to set, so it carries Undo.
  const clearFilters = (keepQuery) => {
    const before = filters
    setFilters((f) => ({ ...emptyFilters(), query: keepQuery ? f.query : '' }))
    say({ text: t('toast.filtersCleared'), undo: () => setFilters((f) => ({ ...before, query: keepQuery ? f.query : before.query })) })
  }
  const clearAllFilters = () => clearFilters(false)
  // Where else there is something, for an empty lens: a way forward instead of
  // a dead end. Counted with the same filters, so the numbers are honest.
  const elsewhere = VIEWS.filter((v) => v !== prefs.view && counts[v] > 0)

  // What the "what's new" banner actually shows — everything from the last
  // diff, minus whatever was dismissed off THAT diff. See changes.js.
  const visibleChanges = useMemo(
    () => undismissedChanges(changesResult?.changes, dismissedChangeKeys),
    [changesResult, dismissedChangeKeys],
  )

  function dismissChanges() {
    const before = dismissedChangeKeys
    const signatures = (changesResult?.changes ?? []).map(changeSignature)
    setDismissedChangeKeys(signatures)
    saveDismissedChanges(signatures)
    say({
      text: t('toast.changesDismissed'),
      undo: () => { setDismissedChangeKeys(before); saveDismissedChanges(before) },
    })
  }

  function openChange(change) {
    const event = pool.find((e) => e.id === change.key)
    if (event) openEvent(event)
  }

  // ── Actions ─────────────────────────────────────────────────────────────
  function openEvent(event) {
    // As the page reads: what has started today sits after today's own, or first when today has none.
    const [first, ...rest] = stream.days
    const days = first?.key === today ? [...first.events, ...stream.started, ...rest.flatMap((d) => d.events)] : [...stream.started, ...stream.days.flatMap((d) => d.events)]
    // From a fold you go on through what is folded, and from the list through the list.
    const kept = [...stream.days.flatMap((d) => d.kept), ...stream.standingKept]
    setOpenOrder((kept.some((e) => e.id === event.id) ? kept : [...days, ...stream.standing]).map((e) => e.id))
    showEvent(event)
  }
  function showEvent(event) {
    setOpen(event)
    // Opening is the "seen" signal — it's what makes "new to you" mean anything.
    setLocal((l) => (l.seen.includes(event.id) ? l : { ...l, seen: [...l.seen, event.id] }))
  }

  /** Dismissal writes to the event's Radar row so it syncs to every device —
   *  localStorage could only ever hide it on the phone that tapped it, which is
   *  exactly the bug this replaces. The local list stays as an instant optimistic
   *  hide and as the fallback for an event that has no Radar row (a Wanderlist-
   *  only entry), which can't be written to. */
  async function setDismissedState(event, dismissed) {
    const optimistic = (l) => ({
      ...l,
      dismissed: dismissed
        ? [...new Set([...l.dismissed, event.id])]
        : l.dismissed.filter((id) => id !== event.id),
    })
    setLocal(optimistic)
    if (!event.radarId) return { synced: false }
    try {
      await getClient().setDismissed(event.radarId, dismissed)
      setData((d) => ({
        ...d,
        events: d.events.map((e) => (e.id === event.radarId ? { ...e, dismissed } : e)),
      }))
      return { synced: true }
    } catch (err) {
      return { synced: false, error: err.message }
    }
  }

  async function dismiss(event) {
    setOpen((o) => (o?.id === event.id ? null : o))
    const res = await setDismissedState(event, true)
    const name = event.name
    say({
      text: res.synced
        ? t('toast.hiddenEverywhere', { name })
        : res.error
          ? t('toast.hiddenHereError', { name, error: res.error })
          : t('toast.hiddenHere', { name }),
      undo: async () => {
        const back = await setDismissedState(event, false)
        // A Radar row that couldn't be written stays hidden on every other device.
        say({ text: back.error ? t('toast.restoredHereOnly', { name, error: back.error }) : t('toast.restored', { name }) })
      },
    })
  }

  // Swipe right opens the same draft the detail's Save button does — Radar-B never
  // writes to Wanderlist without one (SaveSheet.jsx).
  const wide = useWide()
  const rowProps = { openId: wide ? open?.id : null, compact: prefs.compact === true, swipeEnabled: prefs.swipe !== false, onSwipeHide: dismiss, onSwipeSave: setSaving }

  // Throws when it can't: the sheet stays open and says so.
  async function confirmSave(draft) {
    const entry = await getClient().saveToWanderlist(draft)
    const name = draft.name
    setData((d) => ({ ...d, saved: [...d.saved, entry] }))
    setOpen(null)
    say({
      text: t('toast.saved', { name }),
      undo: async () => {
        try {
          await getClient().unsaveFromWanderlist(entry.id)
          setData((d) => ({ ...d, saved: d.saved.filter((e) => e.id !== entry.id) }))
          say({ text: t('toast.unsaved', { name }) })
        } catch { say({ text: t('toast.unsaveFailed') }) }
      },
    })
  }

  // ── Check: the search itself, on Claude's side (run.js) ─────────────────
  async function check() {
    if (!getLink()) { setShowCheck(true); return }
    try {
      setRun(await startRun())
      say({ text: t('check.started') })
    } catch (err) {
      const why = err.status === 401 ? t('check.refused') : /paused/i.test(err.message) ? t('check.paused') : err.message
      setNoticeRun({ id: `failed:${Date.now()}`, text: t('check.failed', { error: why }) })
    }
  }
  const [noticeRun, setNoticeRun] = useState(null)
  // While it runs, read Notion once a minute; done when new rows arrive, or when its time is up.
  const runRef = useRef(run)
  runRef.current = run
  useEffect(() => {
    if (!run) return undefined
    const tick = async () => {
      setNow(new Date())
      if (document.visibilityState !== 'visible') return
      await load()
      const at = runRef.current?.at
      if (!at) return
      const fresh = addedSince(dataRef.current.events, at)
      const over = Date.now() - at > RUN_MINUTES * 60_000
      if (!fresh && !over) return
      endRun()
      setRun(null)
      if (fresh) say({ text: t('check.done', { n: fresh }) })
      else setNoticeRun({ id: `ended:${at}`, text: t('check.nothing'), session: runRef.current?.session })
    }
    const timer = setInterval(tick, 60_000)
    return () => clearInterval(timer)
  }, [run, load, t, say])

  async function askRecommender() {
    // The week ahead is a question; every date to come would be a list.
    const text = toBrief({ ...stream, days: stream.days.slice(0, 7) }, prefs.view, t)
    const res = await shareNative({ name: 'Radar-B', description: text }, 'Radar-B')
    say(res.copied ? { text: t('toast.copied') } : res.shared ? null : { text: t('toast.copyFailed') })
  }

  // The masthead's tap-to-refresh says what it found. Background refreshes
  // (startup, coming back online, returning to the tab) stay quiet.
  async function refresh() {
    const res = await load()
    if (!res || res.failed === 3) return // the error notice already says so
    say({
      text: !isLive()
        ? t('toast.refreshedDemo')
        : res.failed
          ? t('toast.refreshedPartial')
          : t('toast.refreshed', { n: res.events }),
    })
  }

  // Previous/Next inside the detail. Moving swaps the event in place: no history
  // entry of its own, so Back still returns to the stream in one step.
  const pager = useMemo(() => {
    if (!open) return null
    const byId = new Map(pool.map((e) => [e.id, e]))
    const n = neighbours(openOrder, open.id, (id) => byId.has(id))
    if (n.count < 2 || !n.position) return null
    return { prev: byId.get(n.prevId) ?? null, next: byId.get(n.nextId) ?? null, position: n.position, count: n.count }
  }, [open, openOrder, pool])

  // ── Back gesture / Escape ──────────────────────────────────────────────
  // Each layer owns a history entry while it is open, so the phone's Back closes
  // the detail, the save draft, the filters or Settings instead of leaving the app
  // (src/shared/useBackToClose). Declared in the order layers stack.
  useBackToClose(Boolean(open), () => setOpen(null))
  useBackToClose(showSettings, () => setShowSettings(false))

  // The detail is a full-screen layer, not a ds Modal, so it needs its own Escape.
  // Only while it is on top: the save draft's Modal handles its own.
  useEffect(() => {
    if (!open || saving) return
    // Not the Escape that has just closed the save draft: React re-runs this effect before that
    // same key press has finished reaching the window, and one press closed both.
    const since = performance.now()
    const onKey = (e) => { if (e.key === 'Escape' && e.timeStamp >= since) setOpen(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, saving])

  // `notion` used to sit here whenever the app was live and the Suggested page
  // carried no date — a label reporting the NORMAL state, which is the same
  // thing the detail view's "Preț necunoscut" row was doing. Dropped. `demo` is
  // kept because it is abnormal and worth knowing; a real refresh date is kept
  // because it is news. When there is neither, the button shows its glyph and
  // says nothing.
  //
  // Freshness comes from the POOL's own `Checked` dates, not from the Suggested
  // page's heading — see dates.js's poolFreshnessDays for why. The Suggested
  // heading stays as a fallback for a pool that carries no check date at all.
  const freshDays = useMemo(() => poolFreshnessDays(pool, now), [pool, now])
  const refreshedLine = !isLive()
    ? t('app.demo')
    : freshDays !== null
      ? t('app.updated', { when: relativeDays(freshDays, t) })
      : data.suggested?.refreshedAt
        ? t('app.updated', { when: data.suggested.refreshedAt })
        : null

  // The app's own copy, as opposed to the events' Checked dates above
  // (freshness.js). The normal states — live, or a cache that's minutes old
  // while the refresh runs — say nothing. A failed refresh says so in the error
  // notice, now with the age of what's on screen.
  const conn = connectionState({ live: isLive(), online, lastResult, cache: data })
  const copyAge = relativeAge(conn.since, now, t)
  const CACHED_QUIET_MS = 10 * 60_000
  const freshLine = conn.state === 'offline'
    ? (copyAge ? t('fresh.offline', { when: copyAge }) : t('fresh.offlineEmpty'))
    : conn.state === 'cached' && conn.since && now.getTime() - conn.since > CACHED_QUIET_MS
      ? t('fresh.cached', { when: copyAge })
      : null
  const errorText = !error ? null
    : typeof error === 'string' ? error
    : `${t(error.key, error.vars)}${copyAge && (conn.state === 'failed' || conn.state === 'partial') ? ` ${t('fresh.copyFrom', { when: copyAge })}` : ''}`

  // The filter and settings sheets are modal too (DS Modal traps focus); the
  // page behind them goes inert for the same reason as behind the detail.
  const behindModal = Boolean((open && !wide) || showFilters || showSettings || saving || showCheck)
  const notices = useNotices('radar', Math.max(0, ...Object.values(data.fetchedAt ?? {}).map(Number).filter(Number.isFinite)))
  const dark = document.documentElement.dataset.theme === 'dark' || (prefs.theme === 'system' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches))
  const runMin = run ? Math.max(1, Math.round((now.getTime() - run.at) / 60_000)) : 0
  // What a search finds elsewhere, while it is being typed here.
  const found = searchOn ? { marquee: findIn(marquee, filters.query).length, wanderlist: findIn((data.saved ?? []).filter((e) => !isClosed(e)).map((e) => ({ title: e.name, venue: e.venue, dates: [] })), filters.query).length } : {}
  const datedSoon = marquee.filter((i) => i.dates.length).length

  const keptFold = (list, props) => {
    // Nothing presses you about a run you have kept, so the line says when one is about to close.
    const closing = list.filter((e) => (closesIn(e, now) ?? Infinity) < CLOSING_NOTE_DAYS).length
    return (
      <KeptFold count={list.length} lang={prefs.lang} note={closing ? words(prefs.lang)(closing === 1 ? 'closing1' : 'closing', { n: closing }) : null}>
        {list.map((event) => <EventCard key={event.id} event={event} now={now} onOpen={openEvent} {...props} {...rowProps} />)}
      </KeptFold>
    )
  }

  // Started earlier today: not among what is coming, and not declared over either, since nobody
  // published an end time. Under its own heading, after today's, for when you are running late.
  const startedGroup = stream.started.length > 0 && (
    <section className="dayGroup startedGroup">
      <h2 className="dayHeading ct-day">{t('app.startedToday')}</h2>
      <div className="cards">
        {stream.started.map((event) => (
          <EventCard key={event.id} event={event} now={now} onOpen={openEvent} {...rowProps} />
        ))}
      </div>
    </section>
  )

  return (
    <div className={`app ct-page${wide ? ' ct-two' : ''}`}>
      {/* While the detail is open it is a modal dialog: the stream behind it is
          `inert`, so Tab can't wander into cards you can't see and a screen
          reader doesn't read them. */}
      <header className="masthead" inert={behindModal ? true : undefined}>
        {/* The B is a bee — the Eye-Bee-M rebus, played straight. Decorative: the heading's label is the name. */}
        <Masthead here="radar" lang={prefs.lang} name="Radar-B" onTop={days.top} context={context}
          word={<span className="wordmark" aria-hidden="true"><span>Radar-</span><BeeMark className="wordmarkBee" /></span>}
          status={run ? t('check.running', { n: runMin }) : loading ? t('app.refreshing') : refreshedLine ?? t('app.refresh').toLowerCase()}
          statusLabel={t('app.refresh')} onStatus={refresh} busy={loading}
          action={{ label: t('check.label'), short: run ? words(prefs.lang)('checking') : words(prefs.lang)('check'), Icon: RefreshIcon, busy: Boolean(run), disabled: Boolean(run), onClick: check }}
          search={{
            value: filters.query, onChange: (query) => setFilters((f) => ({ ...f, query })), open: searching, onOpen: setSearching,
            placeholder: t('app.searchPlaceholder'), label: t('app.search'),
            note: <Elsewhere counts={found} context={{ ...context, find: filters.query }} lang={prefs.lang} />,
          }}
          filterCount={filterCount} onFilter={() => setShowFilters(true)}
          dark={dark} onTheme={() => { const theme = dark ? 'light' : 'dark'; setShared('theme', theme); setPrefs((p) => ({ ...p, theme })) }}
          guide="/radar-b-guide.html" onSettings={() => setShowSettings(true)}
        />
        <Bar lang={prefs.lang} label={t('app.lenses')} onTop={days.top}
          tabs={VIEWS.map((id) => ({ id, label: viewLabel(id, t), count: id === 'ahead' ? 0 : counts[id] }))}
          tab={prefs.view} onTab={(view) => { setPrefs((p) => ({ ...p, view })); window.scrollTo?.({ top: 0, behavior: 'instant' }) }}
          views={[{ id: 'cards', label: words(prefs.lang)('cards'), Icon: CardsIcon }, { id: 'compact', label: words(prefs.lang)('compact'), Icon: RowsIcon }]}
          view={prefs.compact ? 'compact' : 'cards'} onView={(v) => { const compact = v === 'compact'; setShared('compact', compact); setPrefs((p) => ({ ...p, compact })) }}>
          <WeekStrip days={week} label={t('app.week')} locale={prefs.lang === 'ro' ? 'ro-RO' : 'en-GB'} active={days.active} onPick={pickDay} />
        </Bar>
      </header>

      <main className="stream" inert={behindModal ? true : undefined}>
        <div className="streamTop">
          <KindRow kinds={kinds} value={filters.categories} onChange={(categories) => setFilters((f) => ({ ...f, categories }))} lang={prefs.lang} />
          <FilterLine parts={filterParts} onClear={() => clearFilters(true)} lang={prefs.lang} />
          <div className="ct-notices">
            {freshLine && notices.shows('fresh') && <Notice role="status" lang={prefs.lang} onAway={() => notices.putAway('fresh')}>{freshLine}</Notice>}
            {/* Offline already says why nothing refreshed; the fetch error would only repeat it. */}
            {errorText && conn.state !== 'offline' && notices.shows('error') && <Notice tone="care" role="alert" lang={prefs.lang} onAway={() => notices.putAway('error')}>{errorText}</Notice>}
            {noticeRun && (
              <Notice tone="care" role="status" lang={prefs.lang} onAway={() => setNoticeRun(null)}>
                {noticeRun.text}{noticeRun.session && <> <a href={noticeRun.session} target="_blank" rel="noopener">{t('check.see')}</a></>}
              </Notice>
            )}
          </div>
        </div>

        <Changes
          result={changesResult ? { ...changesResult, changes: visibleChanges } : changesResult}
          now={now}
          onDismiss={dismissChanges}
          onOpen={openChange}
        />

        {!loading && pool.length > 0 && <FirstRunHint swipe={prefs.swipe !== false} />}

        {loading && pool.length === 0 && (
          <div className="cards">
            <div className="skeleton" /><div className="skeleton" /><div className="skeleton" />
          </div>
        )}

        {!loading && stream.total === 0 && stream.kept > 0 && <p className="ct-quiet">{words(prefs.lang)('allKept')}</p>}
        {!loading && stream.total + stream.kept === 0 && (
          <div className="empty">
            <RadarIcon style={{ color: 'var(--color-faint)' }} />
            <h2>{t('empty.title')}</h2>
            <p>{t(`empty.${prefs.view}`)}</p>
            {(filtersOn || searchOn) ? <p>{t('empty.filtersActive')}</p> : prefs.view === 'ahead' && freshDays !== null && <p>{t('empty.fill', { when: relativeDays(freshDays, t) })}</p>}
            {elsewhere.length > 0 ? (
              <>
                <p>{t('empty.elsewhere')}</p>
                <div className="chipRow emptyLenses">
                  {elsewhere.map((v) => (
                    <button key={v} type="button" className="ct-chip" onClick={() => setPrefs((p) => ({ ...p, view: v }))}>
                      {viewLabel(v, t)}<span className="n"> {counts[v]}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (filtersOn || searchOn) && <p>{t('empty.noneAnywhere')}</p>}
            {(filtersOn || searchOn) && (
              <button type="button" className="ct-chip" onClick={clearAllFilters}>{t('filters.clearAll')}</button>
            )}
          </div>
        )}

        {/* Open exhibitions but nothing with a date: said, with the way to where there is something. */}
        {!loading && prefs.view === 'ahead' && stream.total + stream.kept > 0 && stream.days.length === 0 && !filtersOn && !searchOn && (
          <div className="thin">
            <p>{t('empty.ahead')} {freshDays !== null && t('empty.fill', { when: relativeDays(freshDays, t) })}</p>
            <Elsewhere counts={{ marquee: datedSoon }} context={context} lang={prefs.lang} />
          </div>
        )}

        {(shownDays[0]?.key !== today) && startedGroup}
        {shownDays.map((day) => (
          <Fragment key={day.key}>
            <section data-day={day.key} className="dayGroup">
              <DayHead title={dayHeading(day.key, now, t)} date={day.key} plans={plans.get(day.key)} listed={new Set([...day.events, ...day.kept].map((e) => e.findingsId).filter(Boolean))} counts={{ marquee: marqueeByDay.get(day.key) }} lang={prefs.lang}
                context={{ kind: context.kind }} />
              {day.events.length > 0 && <div className="cards">
                {day.events.map((event) => (
                  <EventCard key={event.id} event={event} day={day.key} now={now} onOpen={openEvent} {...rowProps} />
                ))}
              </div>}
              {keptFold(day.kept, { day: day.key })}
            </section>
            {day.key === today && startedGroup}
          </Fragment>
        ))}

        {stream.standing.length + stream.standingKept.length > 0 && (
          <section data-day="" className="dayGroup">
            {/* Long runs and undated things, kept out of the day groups — an
                exhibition open for four months does not belong under "Saturday". */}
            <h2 className="dayHeading ct-day">{t('app.anytime')}</h2>
            <div className="cards">
              {stream.standing.map((event) => (
                <EventCard key={event.id} event={event} now={now} onOpen={openEvent} {...rowProps} />
              ))}
            </div>
            {keptFold(stream.standingKept)}
          </section>
        )}

        {stream.total > 0 && (
          <button type="button" className="ct-chip" style={{ alignSelf: 'center' }} onClick={askRecommender}>
            {t('app.askSkill')}
          </button>
        )}

        {data.suggested?.links?.length > 0 && (
          <details>
            <summary className="sectionTitle" style={{ cursor: 'pointer' }}>{t('app.weekSources')}</summary>
            <ul className="sources">
              {data.suggested.links.map((l, i) => (
                <li key={i} className="source">
                  <span>
                    {l.url ? <a href={l.url} target="_blank" rel="noreferrer">{l.source}</a> : l.source}
                    {l.pending && <span style={{ color: 'var(--color-faint)' }}> · {t('app.notPublished')}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>

      {/* Always mounted, so a screen reader is already listening when a message lands. */}
      <div className="toastRegion" role="status" aria-live="polite">
        {toast && (
          <div className="toast ct-toast">
            <span className="toastText">{toast.text}</span>
            {toast.undo && (
              <button type="button" className="toastUndo" onClick={() => { dropToast(toast); toast.undo() }}>
                <UndoIcon /> {t('app.undo')}
              </button>
            )}
          </div>
        )}
      </div>

      {wide && !open && <NothingOpen lang={prefs.lang} />}
      {open && (
        <EventDetail
          wide={wide}
          event={open}
          prev={pager?.prev}
          next={pager?.next}
          position={pager?.position}
          count={pager?.count}
          onGo={showEvent}
          paging={!saving}
          now={now}
          onClose={() => setOpen(null)}
          onSave={setSaving}
          onDismiss={dismiss}
          onCalendar={() => say({ text: t('toast.calendar') })}
          marquee={marquee}
          lang={prefs.lang}
        />
      )}

      {saving && (
        <SaveSheet
          event={saving}
          now={now}
          plansOn={plansOn}
          onCancel={() => setSaving(null)}
          onConfirm={confirmSave}
          lang={prefs.lang}
        />
      )}

      {showFilters && (
        <FilterSheet filters={filters} facets={allFacets} onChange={setFilters} onClose={() => setShowFilters(false)}
          resultCount={counts[prefs.view]} lang={prefs.lang} />
      )}

      {showCheck && (
        <CheckSheet lang={prefs.lang} onClose={() => setShowCheck(false)} onSaved={() => { setShowCheck(false); say({ text: t('check.saved') }) }} />
      )}

      {showSettings && (
        <SettingsModal
          prefs={prefs}
          onSet={(name, value) => setPrefs((p) => ({ ...p, [name]: value }))}
          onLang={(lang) => setPrefs((p) => ({ ...p, lang }))}
          linked={Boolean(getLink())}
          onCheck={() => { setShowSettings(false); setShowCheck(true) }}
          intake={prefs.intake}
          onIntake={(intake) => setPrefs((p) => ({ ...p, intake }))}
          hiddenCounts={hiddenCounts}
          onClose={() => setShowSettings(false)}
          onSaved={() => { setShowSettings(false); say({ text: t('toast.settingsSaved') }); load() }}
        />
      )}
    </div>
  )
}

/**
 * `App` owns `prefs` and only renders the UI beneath a `LangProvider`.
 *
 * The language has to be readable by `useT()` *above* every component that
 * translates, so it can't live inside the translated tree. Holding all of prefs
 * here keeps one source of truth — an earlier version kept language in App and
 * everything else in RadarB, which needed a polling interval to stay in step.
 */
export default function App() {
  const [prefs, setPrefs] = useState(loadPrefs)
  return (
    <LangProvider lang={prefs.lang}>
      <RadarB prefs={prefs} setPrefs={setPrefs} />
    </LangProvider>
  )
}
