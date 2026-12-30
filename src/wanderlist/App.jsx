import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { entryIdFromHash, findById, notionUrlForId } from './deeplink.js'
import './palette.css'
import '../city/city.css'
import './wanderlist.css'
import { isTransient } from './offlineClient.js'
import { getClient, isLive, loadPreset, savePreset, applyPreset, modeOf, themeMode, loadViewPrefs, saveViewPrefs } from './store.js'
import { formatMedium, todayKey } from './dates.js'
import { triage, filterByStatus, filterByFlags, filterBySearch, filterByShared, FLAGS } from './search.js'
import MenuBar from './MenuBar.jsx'
import FilterSheet from './FilterSheet.jsx'
import FirstRunHint from './FirstRunHint.jsx'
import ListView from './ListView.jsx'
import CalendarView from './CalendarView.jsx'
import EntryView from './EntryView.jsx'
import EntryEditor from './EntryEditor.jsx'
import SettingsModal from './SettingsModal.jsx'
import StatsPage from './StatsPage.jsx'
import MapModal from './MapModal.jsx'
import PlanSheet from './PlanSheet.jsx'
import SyncBanner from './SyncBanner.jsx'
import Ask from './Ask.jsx'
import { WeekStrip } from '../city/WeekStrip.jsx'
import { weekAhead } from './week.js'
import { dayOf } from './byDay.js'
import { splitPlace } from './sections.js'
import { KindRow } from '../city/KindRow.jsx'
import { FilterLine } from '../city/Sheet.jsx'
import { Elsewhere } from '../city/DayHead.jsx'
import { Notice, useNotices } from '../city/Notice.jsx'
import { NothingOpen, useWide } from '../city/Wide.jsx'
import { useDays } from '../city/useDays.js'
import { kindsIn } from '../city/kinds.js'
import { clearHandoff, takeHandoff } from '../city/handoff.js'
import { countByDay, findIn, readLedger } from '../city/ledger.js'
import { setShared, useSharedSettings } from '../city/settings.js'
import { words } from '../city/words.js'
import { useFullscreenOnTap } from '../shared/useFullscreenOnTap'
import { useConfirm } from '../shared/useConfirm'
import { isClosed } from '../shared/findings.js'
import { useNotice } from '../shared/notice'
import { PaidSheet, ReviewSheet } from './Paid.jsx'
import { hasStarted } from './dates.js'
import { toReview } from './stats.js'
import { useBackToClose } from '../shared/useBackToClose'
import { neighbours } from '../shared/useSwipePager'

// The list's empty state, tailored to *why* it's empty — a search or flag with no hits, a
// Backlog filter with nothing left to do, or a Done filter with nothing checked off
// yet. When there are no entries at all, undefined falls through to ListView's own
// first-run copy.
function emptyMessage(filtering, status, totalCount) {
  if (filtering) return 'Nothing matches these filters.'
  if (totalCount === 0) return undefined
  if (status === 'todo') return 'Your backlog is clear — everything on it is done.'
  if (status === 'going') return 'Nothing marked going right now.'
  if (status === 'ideas') return 'No loose ideas right now — everything has a date or is done.'
  if (status === 'attended') return 'Nothing attended or skipped yet.'
  return undefined
}

export default function App() {
  // Opens on what was last read, while it is read again (offlineClient's `cached`).
  const [entries, setEntries] = useState(() => getClient().cached?.() ?? [])
  // What came along from Radar-B or Marquee: a day, a kind, a search (src/city/handoff.js).
  const [arrived] = useState(takeHandoff)
  useEffect(clearHandoff, [])
  const [goTo, setGoTo] = useState(arrived?.day ?? null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [focus, setFocus] = useState(null)      // null | {kind:'view', entry} | {kind:'edit', initial}
  // `wanderlist.html#/entry/<id>` — Radar-B's handoff back into this app. Read
  // once at startup, held until the list has loaded, then consumed.
  const [pendingEntryId, setPendingEntryId] = useState(() => entryIdFromHash(window.location.hash))
  const [deepLinkMiss, setDeepLinkMiss] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [live, setLive] = useState(isLive())
  const [offline, setOffline] = useState(false)
  // The outbox's state for SyncBanner: { phase, pending, blocked, error, blockedOps,
  // storageProblem }. phase: 'idle' | 'syncing' | 'failed' | 'blocked'.
  const [sync, setSync] = useState(null)

  // Read once at mount (lazy initializer) — not per render, which re-hit localStorage on
  // every keystroke while searching.
  const [initialViewPrefs] = useState(loadViewPrefs)
  const [view, setView] = useState(initialViewPrefs.view) // 'list' | 'calendar'
  const [status, setStatus] = useState(initialViewPrefs.status)
  const [query, setQuery] = useState(arrived?.find ?? '')
  const [searchOpen, setSearchOpen] = useState(false)
  const [kinds, setKinds] = useState(arrived?.kind ? [arrived.kind] : [])
  const [only, setOnly] = useState(null) // { scope: 'place' | 'tags', value }: what one item shares with others
  const [showFilter, setShowFilter] = useState(false)
  const [scope, setScope] = useState('all')
  const [sort, setSort] = useState(initialViewPrefs.sort)
  const [ticketsOnly, setTicketsOnly] = useState(initialViewPrefs.ticketsOnly)
  const [swipe, setSwipe] = useState(initialViewPrefs.swipe !== false)
  const [compact, setCompact] = useState(Boolean(initialViewPrefs.compact))
  const [fullscreen, setFullscreen] = useState(initialViewPrefs.fullscreen === true)
  useFullscreenOnTap(fullscreen)
  const [paidFor, setPaidFor] = useState(null)   // the entry the Paid sheet is open on
  const [reviewing, setReviewing] = useState(false)
  const [planFor, setPlanFor] = useState(null)   // the entry the Plan sheet is open on
  // The order an open item was reached from (ids), for its Previous/Next: the list as
  // filtered and sorted, or the calendar by date. Frozen at open — see useSwipePager.
  const [viewOrder, setViewOrder] = useState([])
  const { notice: toast, say: showToast, drop: dropToast } = useNotice() // null | { text, undo? }
  const [preset, setPresetState] = useState(loadPreset())
  const [mode, setMode] = useState(() => themeMode())

  const today = todayKey()
  const open = useMemo(() => entries.filter((e) => !isClosed(e)).length, [entries])
  const unnoted = useMemo(() => toReview(entries).length, [entries])
  // Apply <html data-theme> + mobile bar colour and persist whenever the preset changes.
  useEffect(() => { applyPreset(preset); savePreset(preset) }, [preset])

  // Remember the last view/status/flags/sort so a reload opens back up where you left it.
  useEffect(() => { saveViewPrefs({ view, status, sort, ticketsOnly, swipe, fullscreen, compact }) }, [view, status, sort, ticketsOnly, swipe, fullscreen, compact])

  // What another tab, another of the three apps or the guide changed, and the phone going dark at dusk.
  const reread = useCallback(() => {
    setPresetState(loadPreset())
    setMode(themeMode())
    const p = loadViewPrefs()
    setSwipe(p.swipe !== false)
    setCompact(Boolean(p.compact))
    setFullscreen(p.fullscreen === true)
  }, [])
  useSharedSettings('wanderlist', reread)
  useEffect(() => {
    const phone = window.matchMedia?.('(prefers-color-scheme: dark)')
    phone?.addEventListener?.('change', reread)
    return () => phone?.removeEventListener?.('change', reread)
  }, [reread])
  const setSharedHere = (name, value) => {
    setShared(name, value)
    reread()
  }

  // Opening an item or the editor swaps content in place — the page never navigates, so
  // scroll to the top so a long detail/editor doesn't land mid-page. Coming back puts the
  // list where you left it: returning to the top of a long backlog after every item made
  // working down it a chore.
  const listScrollRef = useRef(0)
  // With room for both, an open item stands beside the list; otherwise it, and always the editor, covers it.
  const wide = useWide()
  // Stats is a page like an item's (StatsPage.jsx): beside the list when there is room, over it when not.
  const beside = wide && (focus?.kind === 'view' || focus?.kind === 'stats')
  const covered = Boolean(focus) && !beside
  const hadFocusRef = useRef(false)
  // Read at the tap that opens something, before React renders the short detail — after
  // that the browser has already clamped scrollY to the new page.
  function openFocus(next) {
    if (!covered) listScrollRef.current = window.scrollY
    setFocus(next)
  }
  useEffect(() => {
    const has = Boolean(covered)
    if (has) window.scrollTo({ top: 0, behavior: 'instant' })
    else if (hadFocusRef.current) window.scrollTo({ top: listScrollRef.current, behavior: 'instant' })
    hadFocusRef.current = has
  }, [focus, covered])

  // Re-read the outbox's state into the banner. `phase` carries over unless given.
  const refreshSync = useCallback((client, phase) => {
    if (!client?.status) { setSync(null); return }
    const s = client.status()
    setSync(prev => {
      const next = phase ?? (s.blocked ? 'blocked' : s.pending ? (prev?.phase === 'failed' ? 'failed' : 'idle') : 'idle')
      return { ...s, phase: next, error: s.lastError ?? (next === 'idle' ? null : prev?.error ?? null) }
    })
  }, [])

  const lastLoadRef = useRef(0)
  // Quick changes on their way to Notion (updateFields): how many, in what order, and each item as last known saved.
  const writes = useRef({ waiting: 0, seq: 0, chain: Promise.resolve(), known: new Map() })
  const [reads, setReads] = useState(0) // when the list was last asked for: a notice put away comes back with the next
  const toastRef = useRef(null)
  // `force` skips the transient-failure backoff (reconnecting, Retry); `includeBlocked`
  // also retries changes Notion refused (only from the Retry button).
  const load = useCallback(async ({ force = false, includeBlocked = false } = {}) => {
    lastLoadRef.current = Date.now()
    setReads(lastLoadRef.current)
    setLoading(true)
    setLoadError('')
    const client = getClient()
    const seq = writes.current.seq
    try {
      if (client.sync && navigator.onLine !== false && client.hasPending()) {
        refreshSync(client, 'syncing')
        const r = await client.sync({ force, includeBlocked })
        refreshSync(client, r.error && isTransient(r.error.kind) ? 'failed' : r.blocked ? 'blocked' : 'idle')
        if (r.error) setSync(s => (s ? { ...s, error: r.error } : s))
        if (r.synced > 0) toastRef.current?.({ text: r.remaining ? `Synced ${r.synced} of ${r.synced + r.remaining} changes to Notion` : `Synced ${r.synced} change${r.synced === 1 ? '' : 's'} to Notion` })
        // An item created offline has just got its real id: keep it open if it was.
        const created = r.created || {}
        if (Object.keys(created).length) {
          setFocus(f => (f?.kind === 'view' && created[f.entry.id] ? { kind: 'view', entry: { ...f.entry, id: created[f.entry.id], pending: false } } : f))
        }
      }
      const list = await client.listEntries()
      setOffline(Boolean(client.offline))
      // Something was tapped while this was read: it may be older than what is on screen, and settle reads again.
      if (writes.current.waiting || writes.current.seq !== seq) return
      setEntries(list)
      // Re-point an open item at its fresh copy (and its new id, once synced).
      setFocus(f => (f?.kind === 'view' ? { kind: 'view', entry: list.find(e => e.id === f.entry.id) || f.entry } : f))
      refreshSync(client)
    } catch (err) {
      // Notion's "slow down" passes by itself; the list on screen stands meanwhile.
      setLoadError(err.status === 429 ? 'Notion asked for a short pause. This is your list as last read; tap the line under the name to read it again.' : err.message || 'Could not load your list.')
      refreshSync(client)
    } finally {
      setLoading(false)
    }
  }, [refreshSync])

  const retrySync = () => load({ force: true, includeBlocked: true })
  function discardChange(opId) {
    const client = getClient()
    client.discardOp?.(opId)
    load()
  }

  useEffect(() => { load() }, [load])

  // Resolve the incoming deep link once the list is actually there. The hash is
  // cleared either way — with the entry open, a reload should show that entry
  // and then behave like a normal visit, not re-navigate forever.
  useEffect(() => {
    if (!pendingEntryId || loading) return
    const entry = findById(entries, pendingEntryId)
    if (entry) { setViewOrder([]); setFocus({ kind: 'view', entry }) }
    else setDeepLinkMiss(pendingEntryId)
    setPendingEntryId(null)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [pendingEntryId, loading, entries])

  // Reconnecting flushes the outbox and refreshes; losing the connection flips the banner.
  useEffect(() => {
    // Connectivity is back: retry what's waiting straight away, backoff or not.
    const onOnline = () => load({ force: true })
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [load])

  // Findings can change from outside this tab entirely — most often Claude.ai's Notion
  // connector adding something while this tab sat in the background. Refresh whenever the
  // tab regains focus, same idea as the reconnect refresh above; throttled so rapid
  // alt-tabbing doesn't hit Notion on every switch.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastLoadRef.current < 10000) return
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  // Which part of the list, and what is asked of it: everything but the order and the kind.
  const asked = useMemo(
    () => filterByShared(filterBySearch(filterByFlags(filterByStatus(entries, status), { ticketsOnly }), query, scope), only),
    [entries, status, ticketsOnly, query, scope, only]
  )
  const kindRow = useMemo(() => kindsIn(asked, e => e.category), [asked])
  const calendarEntries = useMemo(() => (kinds.length ? asked.filter(e => kinds.includes(e.category)) : asked), [asked, kinds])
  // The calendar places things by date; the list has an order.
  const filtered = useMemo(() => triage(calendarEntries, { status: 'all', sort, today }), [calendarEntries, sort, today])
  const filtering = query.trim().length > 0 || ticketsOnly || Boolean(only) || kinds.length > 0
  const flags = FLAGS.filter(f => ({ ticketsOnly })[f.key]).map(f => f.key)
  const flagCounts = useMemo(() => {
    const base = filterByStatus(entries, status)
    return Object.fromEntries(FLAGS.map(f => [f.key, filterByFlags(base, { [f.key]: true }).length]))
  }, [entries, status])

  // ── The week, and what the other two apps know about it ──
  const demo = !live
  const week = useMemo(() => weekAhead(calendarEntries, today), [calendarEntries, today])
  const radar = useMemo(() => readLedger('radar', { demo }), [demo])
  const marquee = useMemo(() => readLedger('marquee', { demo }), [demo])
  const counts = useMemo(() => {
    const of = list => countByDay(kinds.length ? list.filter(i => kinds.includes(i.kind)) : list)
    return { radar: of(radar), marquee: of(marquee) }
  }, [radar, marquee, kinds])
  const pictured = useMemo(() => [...marquee, ...radar].filter(i => i.image), [marquee, radar])
  const listed = !covered && view === 'list'
  const days = useDays({ on: listed && sort === 'day', changed: filtered })
  // A day to go to: from another app, or from the week while the list is in another order.
  function pickDay(date) {
    if (sort === 'day' && filtered.some(e => dayOf(e, today) === date)) { days.go(date); return }
    setSort('day')
    setGoTo(date)
  }
  useEffect(() => {
    if (!goTo || !listed || sort !== 'day' || !filtered.length) return
    days.go(goTo, { instant: true })
    setGoTo(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the list has been drawn that way
  }, [goTo, listed, sort, filtered])
  const context = { day: days.active && days.active > today ? days.active : null, kind: kinds.length === 1 ? kinds[0] : null }

  // Calendar order for Previous/Next: dated entries by their date, as the grid reads.
  const calendarOrder = useMemo(
    () => calendarEntries
      .filter(e => e.plannedDate || e.dateExpiring)
      .map(e => ({ id: e.id, key: `${e.plannedDate || e.dateExpiring}T${e.plannedTime || ''}`, name: e.name || '' }))
      .sort((a, b) => a.key.localeCompare(b.key) || a.name.localeCompare(b.name))
      .map(e => e.id),
    [calendarEntries]
  )
  function openView(entry, order) {
    setViewOrder(order || [])
    openFocus({ kind: 'view', entry })
  }
  // Previous/Next from the open item. Moving replaces the item in place: no history
  // entry of its own, so Back still returns to the list in one step.
  const pager = useMemo(() => {
    if (focus?.kind !== 'view') return null
    const byId = new Map(entries.map(e => [e.id, e]))
    const n = neighbours(viewOrder, focus.entry.id, id => byId.has(id))
    if (n.count < 2 || !n.position) return null
    return { prev: byId.get(n.prevId) || null, next: byId.get(n.nextId) || null, position: n.position, count: n.count }
  }, [focus, viewOrder, entries])

  function openAdd() {
    setSaveError('')
    openFocus({ kind: 'edit', initial: {} })
  }

  // What an item shares with others, from its own page or from Stats: a place, a tag, a kind. It is the
  // backlog that is asked, what you could still go to, never what you have been to; Stats counts the whole
  // list, so it asks the whole list. Said in the line over the list, not typed into the search box, which
  // brought the keyboard up over what you wanted to read (2026-12-22).
  function filterByChip(chipScope, value, part = 'todo') {
    setQuery('')
    setSearchOpen(false)
    setKinds(chipScope === 'category' ? [value] : [])
    setOnly(chipScope === 'category' ? null : { scope: chipScope, value })
    setStatus(part)
    setTicketsOnly(false)
    setView('list')
    setFocus(null)
    if (beside) window.scrollTo?.({ top: 0, behavior: 'instant' })
    listScrollRef.current = 0
  }

  async function handleSave({ photoAction, ticketsAction, ...entry }) {
    setSaving(true)
    setSaveError('')
    try {
      const client = getClient()
      const wasNew = !entry.id
      let saved = entry.id ? await client.updateEntry(entry.id, entry) : await client.createEntry(entry)
      // A brand-new entry now has a real (or queued-offline) id. Retarget the still-open
      // editor at it immediately — before the photo/ticket steps below, which can still
      // throw. Without this, a failure there leaves the editor's `initial.id` at null, so
      // pressing Save again re-submits as a create and duplicates the entry instead of
      // patching the one that already exists.
      if (wasNew && saved.id) {
        setFocus(f => (f?.kind === 'edit' ? { kind: 'edit', initial: { ...f.initial, id: saved.id } } : f))
        // …and put it on the list now, so Cancel after a failed attach lands on the entry
        // that does exist rather than on a list that doesn't show it yet.
        setEntries(list => [saved, ...list.filter(e => e.id !== saved.id)])
      }
      // Photo/ticket actions need a real page id, and Notion itself. If the base save just
      // got queued offline (saved.pending) there's nothing to attach to yet — and saying
      // "saved" would imply the files were too, so the note below says they weren't.
      let note = ''
      if ((photoAction || ticketsAction) && saved.pending) {
        const what = [photoAction?.type === 'set' && 'photo', photoAction?.type === 'remove' && 'photo removal', ticketsAction && 'tickets'].filter(Boolean).join(' and ')
        note = `Saved on this device, but the ${what} couldn’t go with it offline and ${what.endsWith('s') ? 'were' : 'was'} not saved. Add ${what.endsWith('s') ? 'them' : 'it'} again once you’re online.`
      } else {
        // The entry itself is in Notion now. A failure from here on is an ATTACHMENT
        // failure, and is reported as one — the editor stays open on the saved entry
        // with the upload still in hand, so Save again retries just the attaching.
        try {
          if (photoAction?.type === 'set') saved = await client.attachPhoto(saved.id, { ref: photoAction.ref, name: photoAction.name })
          else if (photoAction?.type === 'remove') saved = await client.removePhoto(saved.id)
        } catch (err) {
          throw new Error(`“${entry.name}” is saved, but the photo ${photoAction.type === 'set' ? 'was uploaded and not attached' : 'wasn’t removed'} (${err.message || 'Notion error'}). Press Save again to retry.`, { cause: err })
        }
        try {
          if (ticketsAction) saved = await client.setTickets(saved.id, ticketsAction.files)
        } catch (err) {
          throw new Error(`“${entry.name}” is saved${photoAction ? ' with its photo' : ''}, but the tickets weren’t updated (${err.message || 'Notion error'}). Press Save again to retry.`, { cause: err })
        }
      }
      editorDirtyRef.current = false
      // The save is done. A refresh that fails now (a blip) mustn't read as a failed
      // save: fall back to what Notion just returned.
      let fresh = saved
      try {
        const read = await client.listEntries()
        // Read right after the write, the row can still be the old one, or not there yet: what Notion just
        // confirmed goes on top. A change still waiting on this device is in the list already.
        const list = saved.pending ? read
          : read.some(e => e.id === saved.id) ? read.map(e => (e.id === saved.id ? saved : e)) : [saved, ...read]
        setEntries(list)
        setOffline(Boolean(client.offline))
        fresh = list.find(e => e.id === saved.id) || saved
      } catch {
        setEntries(list => (wasNew ? [saved, ...list.filter(e => e.id !== saved.id)] : list.map(e => (e.id === saved.id ? saved : e))))
      }
      refreshSync(client)
      setFocus({ kind: 'view', entry: fresh })
      if (note) setSaveError(note)
      else showToast({ text: `${wasNew ? 'Added' : 'Saved'} — ${fresh.name || 'Untitled'}${saved.pending ? ' (on this device; it syncs when you’re online)' : ''}` })
    } catch (err) {
      setSaveError(err.message || 'Could not save — try again.')
      refreshSync(getClient())
    } finally {
      setSaving(false)
    }
  }

  // Shared by the quick toggles (Attended, Going), the swipes and the Plan sheet. What you tapped shows at once;
  // the writes go to Notion one after another, in the order you tapped, and the list is read back only
  // once the last has landed. Read after each, an older answer would undo a newer tap on screen.
  async function updateFields(entry, patch) {
    setSaveError('')
    const q = writes.current
    const updated = { ...entry, ...patch }
    if (!q.known.has(entry.id)) q.known.set(entry.id, { entry, saved: false })
    show(e => (e.id === entry.id ? { ...e, ...patch } : e))
    q.waiting++
    q.seq++
    // Only the patched fields reach Notion — see notionClient.updateEntry.
    const turn = q.chain.then(() => getClient().updateEntry(entry.id, updated, Object.keys(patch)))
    q.chain = turn.catch(() => {})
    let failed = null
    try {
      const saved = await turn
      q.known.set(entry.id, { entry: saved?.id ? saved : updated, saved: true })
    } catch (err) {
      failed = err
      const text = err.status === 429 ? 'Notion asked for a short pause, so that change was not saved. Try it again in a moment.' : err.message || 'Could not update — reloading.'
      // On an item's page the note at the top can be out of sight, and the button is at the foot.
      if (focus?.kind === 'view') showToast({ text, alarm: true })
      else setSaveError(text)
    }
    q.waiting--
    await settle(failed)
    return !failed
  }
  const show = (change) => {
    setEntries(list => list.map(change))
    setFocus(f => (f?.kind === 'view' ? { kind: 'view', entry: change(f.entry) } : f))
  }
  // After the last write: the list as Notion has it, with what it just confirmed on top, since a read
  // right after a write can still give the old row. Without a list, back to what is known to be saved.
  async function settle(failed) {
    const q = writes.current
    if (q.waiting) return
    const seq = q.seq
    const client = getClient()
    let list = null
    // After "slow down", asking again at once would only fail twice.
    if (failed?.status !== 429) {
      try { list = await client.listEntries() } catch { /* the change itself is saved; the next read brings the rest */ }
    }
    if (q.seq !== seq) return // tapped again meanwhile: that one settles it
    const at = q.known // React applies `known` later, by when the next change may have begun a new one
    q.known = new Map()
    const known = (e) => { const k = at.get(e.id); return k && (k.saved || !list) ? k.entry : e }
    if (list) {
      const fresh = list.map(known)
      setEntries(fresh)
      setFocus(f => (f?.kind === 'view' ? { kind: 'view', entry: fresh.find(e => e.id === f.entry.id) || f.entry } : f))
    } else show(known)
    setOffline(Boolean(client.offline))
    refreshSync(client)
  }
  // In the list a tap says what it did and offers Undo: the row may have just left. So does a new plan, anywhere.
  // It shows at once, not when saved, so the next tap replaces it; a write that fails takes it back down. The
  // name is left out where you are looking at it.
  function quickToggle(entry, patch, text) {
    const back = Object.fromEntries(Object.keys(patch).map(k => [k, k === 'skipped' ? Boolean(entry[k]) : entry[k]]))
    const mine = { text: focus?.kind === 'view' && focus.entry.id === entry.id ? text : `${text} — ${entry.name || 'Untitled'}`, undo: () => updateFields({ ...entry, ...patch }, back) }
    showToast(mine)
    updateFields(entry, patch).then(ok => { if (!ok) dropToast(mine) })
  }
  // Attended or skipped, never both. The other is written only when it was on: a copy of the database from
  // before Skipped existed must still take a plain Attended.
  const closeAs = (entry, field) => {
    const other = field === 'attended' ? 'skipped' : 'attended'
    return { [field]: !entry[field], ...(!entry[field] && entry[other] ? { [other]: false } : {}) }
  }
  const toggleAttended = (entry) => quickToggle(entry, closeAs(entry, 'attended'), entry.attended ? 'Back on your list' : 'Marked attended')
  const toggleSkipped = (entry) => quickToggle(entry, closeAs(entry, 'skipped'), entry.skipped ? 'Back on your list' : 'Skipped')
  const toggleGoing = (entry) => quickToggle(entry, { going: !entry.going }, entry.going ? 'Back to planned' : 'Going')
  // On the item's own page the button and the line under the title are the answer, and the same button takes
  // it back, so nothing pops up; an Undo still up from something earlier goes, or it would undo the wrong thing.
  const changeHere = (entry, patch) => { dropToast(n => !n.alarm); updateFields(entry, patch) }
  // Paying for something still ahead says you are going; only the first time, so for tickets that are for
  // someone else you turn Going off and it stays off.
  function savePaid(paid) {
    const entry = paidFor
    setPaidFor(null)
    if ((entry.paid ?? null) === paid) return
    const commits = paid > 0 && !entry.paid && !entry.going && !isClosed(entry) && entry.plannedDate && !hasStarted(entry, today)
    changeHere(entry, { paid, ...(commits ? { going: true } : {}) })
  }

  toastRef.current = showToast


  // Leaving the editor. An existing item goes back to its own view, where Edit was
  // pressed (it used to drop you on the list); a new one goes back to the list. Unsaved
  // changes ask first — the phone's Back gesture lands here too, and losing a half-typed
  // description to a stray swipe is the worst kind of surprise. Returns false if kept.
  const editorDirtyRef = useRef(false)
  const [ask, question] = useConfirm()
  function leaveEditor() {
    if (editorDirtyRef.current) {
      // Back wants its answer now: stay, ask, and leave once it is yes.
      void ask({ title: 'Discard your changes?', message: 'What you changed here goes. The saved one stays as it was.', yes: 'Discard', no: 'Keep editing', danger: true })
        .then((yes) => { if (yes) { editorDirtyRef.current = false; leaveEditor() } })
      return false
    }
    editorDirtyRef.current = false
    setSaveError('')
    setFocus(f => {
      if (f?.kind !== 'edit') return f
      const current = f.initial.id && entries.find(e => e.id === f.initial.id)
      return current ? { kind: 'view', entry: current } : null
    })
    return true
  }

  // Back closes the open item (layer 1) or, while editing an existing one, the editor
  // first and the item after (layer 2) — src/shared/useBackToClose.
  useBackToClose(Boolean(focus), () => {
    if (focus?.kind === 'edit' && !focus.initial.id) return leaveEditor()
    setFocus(focus?.from === 'stats' ? { kind: 'stats' } : null)
  })
  useBackToClose(focus?.kind === 'edit' && Boolean(focus.initial.id), leaveEditor)

  // Delete sends the row to Notion's trash; Undo brings it straight back.
  async function handleDelete(entry) {
    setSaving(true)
    setSaveError('')
    try {
      const client = getClient()
      await client.archiveEntry(entry.id)
      setEntries(list => list.filter(e => e.id !== entry.id))
      setFocus(null)
      showToast({
        text: `Deleted — ${entry.name || 'Untitled'}`,
        undo: async () => {
          try {
            await client.restoreEntry(entry.id)
            setEntries(await client.listEntries())
            showToast({ text: `Restored — ${entry.name || 'Untitled'}` })
          } catch (err) {
            setSaveError(err.message || 'Could not restore it — it is still in Notion’s trash.')
          }
        },
      })
    } catch (err) {
      setSaveError(err.message || 'Could not delete — try again.')
    } finally {
      setSaving(false)
    }
  }

  function savePlan(patch) {
    const entry = planFor
    setPlanFor(null)
    // A day to come for something you had skipped puts it back on the list.
    if (entry.skipped && patch.plannedDate >= today) patch = { ...patch, skipped: false }
    if (Object.keys(patch).every(k => (patch[k] || null) === (entry[k] || null))) return
    if (entry.attended) return quickToggle(entry, patch, patch.plannedDate ? `Attended ${formatMedium(patch.plannedDate, today)}` : 'Date cleared')
    quickToggle(entry, patch, !patch.plannedDate ? 'Plan cleared' : `${patch.going ? 'Going' : 'Planned for'} ${formatMedium(patch.plannedDate, today)}`)
  }

  // How many more on the backlog are at the same place: what "2 more on your list here" says and leads to.
  const othersAt = (entry) => (entry.place ? filterByShared(entries.filter(e => !isClosed(e) && e.id !== entry.id), { scope: 'place', value: entry.place }).length : 0)
  const notices = useNotices('wanderlist', reads)

  function onSettingsChanged() {
    const now = isLive()
    setLive(now)
    load()
    showToast({ text: now ? 'Notion settings saved — loading your list' : 'Disconnected — showing the demo list' })
  }

  const itemPage = focus?.kind === 'stats' ? (
    <StatsPage
      entries={entries}
      today={today}
      radar={radar}
      marquee={marquee}
      onBack={() => setFocus(null)}
      onOpen={(e) => { setViewOrder([]); setFocus({ kind: 'view', entry: e, from: 'stats' }) }}
      onChip={(what, value, part = 'todo') => filterByChip(what, value, part)}
      onTab={(part) => { setStatus(part); setView('list'); setFocus(null) }}
      onReview={() => { setFocus(null); setReviewing(true) }}
    />
  ) : focus?.kind === 'view' && (
    <EntryView
              entry={focus.entry}
              onBack={() => setFocus(focus.from === 'stats' ? { kind: 'stats' } : null)}
              onEdit={(e) => { setSaveError(''); openFocus({ kind: 'edit', initial: e }) }}
              onPlan={setPlanFor}
              onChip={filterByChip}
              others={othersAt(focus.entry)}
              radar={radar}
              marquee={marquee}
              onToggleAttended={(e) => changeHere(e, closeAs(e, 'attended'))}
              onToggleGoing={(e) => changeHere(e, { going: !e.going })}
              onToggleSkipped={(e) => changeHere(e, closeAs(e, 'skipped'))}
              onPaid={setPaidFor}
              saving={saving}
              today={today}
              prev={pager?.prev}
              next={pager?.next}
              position={pager?.position}
              count={pager?.count}
              onGo={(e) => setFocus({ kind: 'view', entry: e })}
              paging={!planFor && !paidFor && !reviewing && !showMap && !showSettings}
            />
  )

  return (
    <div className={`container ct-page${wide && !covered ? ' ct-two' : ''}`}>
      {/* The masthead and its bar belong to the list. Over an open item or the editor, which bring
          their own way back, they only pushed the content down a phone screen. */}
      {!covered && <MenuBar
        statusLine={live ? `${open} to go and see` : 'demo mode'}
        loading={loading} onRefresh={() => load({ force: true })}
        status={status}
        onStatus={(part) => { setStatus(part); window.scrollTo?.({ top: 0, behavior: 'instant' }) }}
        query={query}
        scope={scope}
        onQuery={setQuery}
        onScope={setScope}
        searchOpen={searchOpen}
        onSearchOpen={setSearchOpen}
        searchNote={<Elsewhere counts={query.trim() ? { radar: findIn(radar, query).length, marquee: findIn(marquee, query).length } : {}} context={{ ...context, find: query }} />}
        filterCount={flags.length + (sort === 'day' ? 0 : 1) + (kinds.length > 1 ? 1 : 0)}
        onFilter={() => setShowFilter(true)}
        view={view === 'calendar' ? 'calendar' : compact ? 'compact' : 'cards'}
        onView={(v) => {
          setView(v === 'calendar' ? 'calendar' : 'list')
          // Compact or not is one choice for the three apps; the calendar is this one's own.
          if (v !== 'calendar') { setShared('compact', v === 'compact'); setCompact(v === 'compact') }
        }}
        onAdd={openAdd}
        onMap={() => setShowMap(true)}
        onStats={() => openFocus({ kind: 'stats' })}
        onSettings={() => setShowSettings(true)}
        dark={modeOf(preset) === 'dark'}
        onTheme={() => setSharedHere('theme', modeOf(preset) === 'dark' ? 'light' : 'dark')}
        context={context}
        onTop={days.top}
      >
        {view === 'list' && entries.length > 0 && <WeekStrip days={week} label="Day by day" active={days.active} onPick={pickDay} />}
      </MenuBar>}

      <main>
        <div>
          {!covered && (
            <div className="over-list">
              <KindRow kinds={kindRow} value={kinds} onChange={setKinds} />
              <FilterLine
                parts={[
                  only && (only.scope === 'place' ? `At ${splitPlace(only.value)?.name || only.value}` : only.value),
                  ...(kinds.length > 1 ? kinds.map(k => words('en')(k)) : []),
                  ...FLAGS.filter(f => flags.includes(f.key)).map(f => f.label),
                ].filter(Boolean)}
                onClear={() => { setOnly(null); setKinds([]); setTicketsOnly(false) }}
              />
              <div className="ct-notices">
                {!live && notices.shows('demo') && (
                  <Notice onAway={() => notices.putAway('demo')} action={<button type="button" className="ct-chip" onClick={() => setShowSettings(true)}>Connect</button>}>
                    <b>Demo mode.</b> Sample things to do, kept on this device.
                  </Notice>
                )}
                {loadError && notices.shows('load') && <Notice tone="care" aria-live="polite" onAway={() => notices.putAway('load')}>{loadError}</Notice>}
              </div>
            </div>
          )}
          {/* Only among what is done, where the question belongs. */}
          {!covered && status === 'attended' && unnoted > 0 && !filtering && (
            <p className="review-line">{unnoted} to check: did you go, and what did you pay? <button type="button" className="linklike" onClick={() => setReviewing(true)}>Go through {unnoted === 1 ? 'it' : 'them'}</button></p>
          )}
          {!covered && !loading && <FirstRunHint swipe={swipe} />}
          {live && !covered && (
            <SyncBanner sync={sync} offline={offline} onRetry={retrySync} onDiscard={discardChange} />
          )}
          {/* A real id that isn't in this list: filtered out, not yet synced, or
              this browser is in demo mode. Notion is where it definitely is. */}
          {deepLinkMiss && !covered && (
            <div className="error-note" aria-live="polite">
              Couldn’t find that item in your list.{' '}
              <a href={notionUrlForId(deepLinkMiss)} target="_blank" rel="noreferrer">Open it in Notion</a>
              {' · '}
              <button type="button" className="linklike" onClick={() => setDeepLinkMiss(null)}>Dismiss</button>
            </div>
          )}
          {/* Save/toggle errors surface here whenever the editor (which shows its own
              copy) isn't open — otherwise a failed ✓-toggle from the list was silent. */}
          {saveError && focus?.kind !== 'edit' && <Notice tone="care" className="over-list__error" aria-live="polite" onAway={() => setSaveError('')}>{saveError}</Notice>}

          <Ask question={question} />
          {focus?.kind === 'edit' ? (
            <EntryEditor
              initial={focus.initial}
              entries={entries}
              saving={saving}
              error={saveError}
              onSave={handleSave}
              onCancel={leaveEditor}
              onDelete={handleDelete}
              dirtyRef={editorDirtyRef}
              offline={live && (offline || navigator.onLine === false)}
            />
          ) : covered ? itemPage : loading && entries.length === 0 ? (
            // Only the first load shows a placeholder. A refresh (tab regained focus, back
            // online, after a toggle failed) happens behind the list already on screen —
            // swapping it out reset the scroll and flashed the whole page.
            <div className="loading"><p>Gathering your list…</p></div>
          ) : view === 'calendar' ? (
            <CalendarView
              entries={calendarEntries}
              money={entries}
              today={today}
              onOpen={(e) => openView(e, calendarOrder)}
              onChip={filterByChip}
              elsewhere={counts}
              context={{ kind: context.kind }}
            />
          ) : (
            <ListView
              entries={filtered}
              onOpen={(e) => openView(e, filtered.map(f => f.id))}
              counts={counts}
              context={{ kind: context.kind }}
              onToggleAttended={toggleAttended}
              onToggleGoing={toggleGoing}
              onToggleSkipped={toggleSkipped}
              onPlan={setPlanFor}
              swipeEnabled={swipe}
              compact={compact}
              others={pictured}
              openId={beside && focus.kind === 'view' ? focus.entry.id : null}
              today={today}
              sort={sort}
              emptyMessage={emptyMessage(filtering, status, entries.length)}
            />
          )}
        </div>
      </main>

      {wide && !covered && (beside ? <div className="ct-over">{itemPage}</div> : <NothingOpen />)}

      <footer className="foot">
        Wanderlist · a backlog of city things to do, kept in your own Notion
      </footer>

      {showSettings && (
        <SettingsModal
          preset={preset}
          onSetPreset={(id) => { savePreset(id); setSharedHere('theme', modeOf(id)) }}
          shared={{ theme: mode, swipe, fullscreen }}
          onShared={reread}
          onClose={() => setShowSettings(false)}
          onChanged={onSettingsChanged}
        />
      )}
      {planFor && (
        <PlanSheet entry={planFor} saving={saving} onSave={savePlan} onCancel={() => setPlanFor(null)} />
      )}
      {paidFor && <PaidSheet entry={paidFor} onSave={savePaid} onCancel={() => setPaidFor(null)} />}
      {reviewing && <ReviewSheet entries={entries} onSave={updateFields} onClose={() => setReviewing(false)} />}
      {toast && (
        <div className="toast ct-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button type="button" className="toast-undo" onClick={() => { dropToast(toast); toast.undo() }}>Undo</button>
          )}
        </div>
      )}
      {showFilter && (
        <FilterSheet kinds={kindRow} value={kinds} onKinds={setKinds} flags={flags} flagCounts={flagCounts}
          onFlags={(on) => { setTicketsOnly(on.includes('ticketsOnly')) }}
          sort={sort} onSort={setSort} count={`${filtered.length} left`} active={flags.length > 0 || kinds.length > 0 || sort !== 'day'}
          onClear={() => { setTicketsOnly(false); setKinds([]); setSort('day') }} onClose={() => setShowFilter(false)} />
      )}
      {showMap && (
        <MapModal
          entries={entries}
          today={today}
          onOpen={(e) => openView(e)}
          onClose={() => setShowMap(false)}
        />
      )}
    </div>
  )
}
