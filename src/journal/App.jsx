import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import './journal.css'
import { getClient, isLive, clearDraft, saveDraft, getDraft, listDrafts, discardDraft, markSeen, clearEditDraft, getSavedSearches, saveSearch, removeSavedSearch, isSavedSearch, loadPreset, savePreset, applyPreset, nextPreset, modeOf, presetById, THEME_KEY } from './store.js'
import { writeReminderState, previewFromQuery } from './reminders.js'
import { todayKey, findByDate, sortByDateDesc } from './dates.js'
import { filterEntries, parseQuery, chipToken, addToken } from './search.js'
import { downloadJournal } from './exportHtml.js'
import { downloadMarkdown, downloadJson } from './exportText.js'
import { useConnectionIndex } from './useConnectionIndex.js'
import { thread } from './rediscover.js'
import { foldText } from '../shared/text'
import MenuBar from './MenuBar.jsx'
import FirstRunHint from './FirstRunHint.jsx'
import ListView from './ListView.jsx'
import CalendarView from './CalendarView.jsx'
import YearView from './YearView.jsx'
import RediscoverView from './RediscoverView.jsx'
import SyncBanner from './SyncBanner.jsx'
import ExportModal from './ExportModal.jsx'
import SavedSearches from './SavedSearches.jsx'
import EntryView from './EntryView.jsx'
import EntryEditor from './EntryEditor.jsx'
import SettingsModal from './SettingsModal.jsx'
import StatsModal from './StatsModal.jsx'
import OnThisDayModal from './OnThisDayModal.jsx'
import { useBackToClose } from '../shared/useBackToClose'
import { neighbours } from '../shared/useSwipePager'

export default function App() {
  // List is the default landing every time the app opens; Calendar and Year are
  // secondary, reachable from the view menu but never the launch state.
  const [view, setView] = useState('list')
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [focus, setFocus] = useState(null)      // null | {kind:'view', entry} | {kind:'edit', initial}
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  // The status line: one short sentence for what just happened, with Undo where it can
  // be undone. A new one replaces the last (as in Wanderlist).
  const [toast, setToast] = useState(null) // null | { text, undo? }
  const toastTimer = useRef(null)
  const showToast = useCallback((next) => {
    window.clearTimeout(toastTimer.current)
    setToast(next)
    toastTimer.current = window.setTimeout(() => setToast(null), next.undo ? 6000 : 4000)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])
  const [showSettings, setShowSettings] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [onThisDay, setOnThisDay] = useState(null) // null | dateKey
  const [live, setLive] = useState(isLive())
  const [offline, setOffline] = useState(false)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [preset, setPresetState] = useState(loadPreset())
  const [draftTick, setDraftTick] = useState(0) // bump to re-read drafts from storage
  // The order an open delight was reached from (ids), for its Previous/Next: the list as
  // filtered (newest first), or the calendar/heatmap by date. Frozen at open — see
  // src/shared/useSwipePager.
  const [viewOrder, setViewOrder] = useState([])
  // The outbox as the sync banner sees it (live mode only): how many writes wait, which
  // Notion refused and why. Re-read after every load and save.
  const [sync, setSync] = useState(null)
  // An edit Notion refused because the page changed elsewhere: { remote }.
  const [conflict, setConflict] = useState(null)
  const [exportStatus, setExportStatus] = useState(null) // null | { busy, text }
  const [showExport, setShowExport] = useState(false)
  const [saved, setSaved] = useState(() => getSavedSearches())

  // Apply <html data-theme> + mobile bar colour and persist whenever the preset changes.
  useEffect(() => { applyPreset(preset); savePreset(preset) }, [preset])

  // Live-sync with the field guide (and other tabs) via the shared jod_theme key.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === THEME_KEY) setPresetState(loadPreset()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Opening an entry (or the editor) swaps content in place — the page itself
  // never navigates, so without this the scroll position from wherever you were
  // in the list (or a previous entry) carries straight over. Most noticeable on
  // a photo entry, where the height differs enough to land mid-page instead of
  // at the top. Coming back puts the list where you left it (as Wanderlist does):
  // the offset is read at the tap that opens something, before React renders the
  // shorter page — after that the browser has already clamped scrollY to it.
  const listScrollRef = useRef(0)
  const hadFocusRef = useRef(false)
  function openFocus(next) {
    if (!focus) listScrollRef.current = window.scrollY
    setFocus(next)
  }
  useEffect(() => {
    const has = Boolean(focus)
    if (has) window.scrollTo({ top: 0, behavior: 'instant' })
    else if (hadFocusRef.current) window.scrollTo({ top: listScrollRef.current, behavior: 'instant' })
    hadFocusRef.current = has
  }, [focus])

  const lastLoadRef = useRef(0)
  const load = useCallback(async () => {
    lastLoadRef.current = Date.now()
    setLoading(true)
    setLoadError('')
    const client = getClient()
    try {
      // Flush anything written while offline before reading, so a reconnect
      // reconciles first. No-op when the outbox is empty or we're still offline.
      let synced = 0
      if (client.sync && navigator.onLine !== false) { try { synced = (await client.sync()) || 0 } catch { /* stays queued */ } }
      if (synced > 0) showToast({ text: `Synced ${synced} ${synced === 1 ? 'change' : 'changes'} to Notion` })
      const list = await client.listEntries()
      setEntries(list)
      setOffline(Boolean(client.offline))
      return list
    } catch (err) {
      setLoadError(err.message || 'Could not load your journal.')
      return null
    } finally {
      setSync(client.status ? client.status() : null)
      setLoading(false)
    }
  }, [showToast])

  // A photo that fails to load is almost always an expired Notion link (they last about
  // an hour). One refresh brings fresh ones; throttled, since every thumbnail of a stale
  // list fails at once.
  const staleRef = useRef(0)
  const onStalePhoto = useCallback(() => {
    if (navigator.onLine === false || Date.now() - staleRef.current < 60000) return
    staleRef.current = Date.now()
    load()
  }, [load])

  useEffect(() => { load() }, [load])

  // Mirror today's state for the reminders service worker whenever entries change.
  useEffect(() => {
    if (loading) return
    writeReminderState(entries)
  }, [entries, loading])

  // ?notify=nudge|onthisday — fire a one-off preview once entries are in hand (mirrors Touch
  // Grass's ?call=), never more than once per load.
  const previewedRef = useRef(false)
  useEffect(() => {
    if (loading || previewedRef.current) return
    previewedRef.current = true
    previewFromQuery(entries)
  }, [entries, loading])

  // Reconnecting flushes the outbox and refreshes; losing the connection flips the
  // banner immediately (the next read will confirm it's serving from cache).
  useEffect(() => {
    const onOnline = () => load()
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [load])

  // Delights can change from outside this tab — written in Notion itself, or on the
  // phone while this tab sat open on the laptop. Refresh whenever the tab regains focus,
  // as Wanderlist does; throttled so rapid alt-tabbing doesn't hit Notion every time.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastLoadRef.current < 10000) return
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const filtered = useMemo(() => filterEntries(entries, query, scope), [entries, query, scope])
  // Connections are rebuilt only when the entries change; deferred to idle time on a very
  // long journal (useConnectionIndex).
  const index = useConnectionIndex(entries)
  // A query that is exactly one #tag or one @person gets a thread card over the list.
  const threadInfo = useMemo(() => {
    const q = parseQuery(query)
    const only = q.words.length + q.phrases.length + q.not.length === 0 && !q.year && !q.after && !q.before
    if (!only || q.tags.length + q.people.length !== 1) return null
    const t = q.tags.length ? thread(entries, { tag: q.tags[0] }) : thread(entries, { person: q.people[0] })
    if (!t) return null
    const pool = entries.flatMap(e => (q.tags.length ? e.tags : e.people) || [])
    const key = q.tags[0] ?? q.people[0]
    const label = pool.find(v => foldText(v) === key) || key
    return { thread: t, label: q.tags.length ? `#${label}` : label }
  }, [entries, query])
  // Previous/Next orders. The list reads newest first; the calendar and the heatmap
  // read forward in time, so there Next is the following day written.
  const listOrder = useMemo(() => sortByDateDesc(filtered).map(e => e.id), [filtered])
  const dateOrder = useMemo(() => [...listOrder].reverse(), [listOrder])
  const searching = query.trim().length > 0
  // Interrupted, not-yet-saved delights, re-read whenever entries change or a draft
  // is saved/discarded (draftTick). Hidden while searching to keep results clean.
  const drafts = useMemo(() => listDrafts(entries), [entries, draftTick]) // eslint-disable-line react-hooks/exhaustive-deps

  function resumeDraft(dateKey) {
    setSaveError('')
    openFocus({ kind: 'edit', initial: { date: dateKey } })
  }
  function removeDraft(dateKey) {
    const kept = getDraft(dateKey)
    discardDraft(dateKey)
    setDraftTick(t => t + 1)
    showToast({
      text: 'Draft discarded',
      // Only into an empty slot: a draft started since then is never overwritten.
      undo: kept ? () => { if (!getDraft(dateKey)) saveDraft(dateKey, kept); setDraftTick(t => t + 1) } : undefined,
    })
  }

  function chooseView(v) {
    setView(v)
    setFocus(null)
  }

  // Opening a delight notes when, on this device only (Rediscover's "not opened in a
  // while"). Moving with Previous/Next counts as opening.
  const focusId = focus?.kind === 'view' ? focus.entry.id : null
  useEffect(() => { if (focusId) markSeen(focusId) }, [focusId])

  function openToday() {
    const key = todayKey()
    const existing = findByDate(entries, key)
    setSaveError('')
    if (existing) openView(existing, listOrder)
    else openFocus({ kind: 'edit', initial: { date: key } })
  }

  function openView(entry, order) {
    setViewOrder(order || [])
    openFocus({ kind: 'view', entry })
  }
  // The open delight as it is now: a refresh behind it (tab regained focus, a sync)
  // brings the new copy, not the snapshot taken when it was opened.
  const viewing = focus?.kind === 'view' ? (entries.find(e => e.id === focus.entry.id) || focus.entry) : null
  function openNew(dateKey) {
    setSaveError('')
    openFocus({ kind: 'edit', initial: { date: dateKey } })
  }

  // Previous/Next from the open delight. Moving replaces it in place: no history entry
  // of its own, so Back still returns to the list in one step.
  const pager = useMemo(() => {
    if (focus?.kind !== 'view') return null
    const byId = new Map(entries.map(e => [e.id, e]))
    const n = neighbours(viewOrder, focus.entry.id, id => byId.has(id))
    if (n.count < 2 || !n.position) return null
    return { prev: byId.get(n.prevId) || null, next: byId.get(n.nextId) || null, position: n.position, count: n.count }
  }, [focus, viewOrder, entries])

  // Tapping a tag/person chip adds it to the search as an operator (#tag, @person), so
  // chips combine: #light then Mara reads "delights with Mara tagged light". From an open
  // delight or another view it starts a fresh search instead. The list shows from the
  // top: the offset the unfiltered list had means nothing on the filtered one.
  function filterByChip(chipScope, value) {
    const token = chipToken(chipScope, value)
    setQuery(q => (!focus && view === 'list' ? addToken(q, token) : token))
    setView('list')
    listScrollRef.current = 0
    setFocus(null)
    showToast({ text: `Searching for ${token} — clear the search to see every delight` })
  }
  // A plain query (Rediscover's motifs and observations).
  function searchFor(q) {
    setQuery(q)
    setScope('all')
    setView('list')
    listScrollRef.current = 0
    setFocus(null)
  }

  // Leaving the editor. An existing delight goes back to its own view, where Edit was
  // pressed (as in Wanderlist); a new one goes back to where it was started. The editor
  // decides whether it may go: `editorBackRef` holds its answer for the phone's Back —
  // a new delight is kept as a draft, changes to a saved one ask first.
  const editorBackRef = useRef(null)
  function keepDraft(kept) {
    closeEditor()
    if (kept) showToast({ text: 'Kept as a draft — finish it from the list' })
  }
  function closeEditor() {
    setSaveError('')
    setConflict(null)
    setDraftTick(t => t + 1)
    setFocus(f => {
      if (f?.kind !== 'edit') return f
      const current = f.initial.id && entries.find(e => e.id === f.initial.id)
      return current ? { kind: 'view', entry: current } : null
    })
  }
  function editorBack() {
    return editorBackRef.current ? editorBackRef.current() : (closeEditor(), true)
  }

  // Back closes the open delight (layer 1) or, while editing a saved one, the editor
  // first and the delight after (layer 2) — src/shared/useBackToClose. Modals, the
  // photo lightbox and the bar's menus each take their own layer on top.
  useBackToClose(Boolean(focus), () => {
    if (focus?.kind === 'edit' && !focus.initial.id) return editorBack()
    setFocus(null)
  })
  useBackToClose(focus?.kind === 'edit' && Boolean(focus.initial.id), editorBack)

  async function handleSave({ photoAction, ...entry }, { force = false } = {}) {
    setSaving(true)
    setSaveError('')
    setConflict(null)
    const client = getClient()
    try {
      // An edit carries the copy it started from, so a change made elsewhere meanwhile is
      // caught rather than overwritten (notionClient.updateEntry).
      const base = focus?.kind === 'edit' ? (focus.base || focus.initial) : null
      let saved = entry.id ? await client.updateEntry(entry.id, entry, { base, force }) : await client.createEntry(entry)
      // Photo actions need a real page id, and Notion itself — skip if the text
      // save just got queued offline (saved.pending); nothing to attach to yet.
      if (photoAction && !saved.pending) {
        if (photoAction.type === 'set') saved = await client.attachPhoto(saved.id, { ref: photoAction.ref, name: photoAction.name })
        else if (photoAction.type === 'remove') saved = await client.removePhoto(saved.id)
      }
      clearDraft(entry.date) // saved safely — drop the local draft
      if (entry.id) clearEditDraft(entry.id)
      // Merging a refused offline delight into the one already on that day: now it is in,
      // the queued copy can go.
      if (focus?.mergeOp && client.withdraw) client.withdraw(focus.mergeOp)      // Refresh from source so Word Count (a Notion formula) reflects the save.
      const list = await client.listEntries()
      setEntries(list)
      const fresh = findByDate(list, saved.date) || saved
      setFocus({ kind: 'view', entry: fresh })
      showToast({
        text: saved.pending
          ? (photoAction
            ? `Saved on this device without the photo — ${photoAction.type === 'remove' ? 'remove' : 'add'} it again once you’re online`
            : 'Saved on this device — it syncs to Notion when you’re back online')
          : entry.id ? 'Saved' : 'Delight added',
      })
    } catch (err) {
      // Draft is still in localStorage, so nothing is lost — the Save button retries.
      if (err?.code === 'conflict') setConflict({ remote: err.remote })
      else setSaveError(err.message || 'Could not save — your draft is kept locally; try again.')
    } finally {
      setSync(client.status ? client.status() : null)
      setSaving(false)
    }
  }

  // The sync banner's actions (SyncBanner.jsx). Each changes only this device's outbox.
  const syncActions = {
    retry: async () => {
      const client = getClient()
      if (client.sync) { try { await client.sync({ includeBlocked: true }) } catch { /* stays queued */ } }
      load()
    },
    keepMine: (op) => { getClient().unblock?.(op.tempId, { force: true }); showToast({ text: 'Keeping your version — sending it to Notion' }); load() },
    useTheirs: (op) => { getClient().withdraw?.(op.tempId); clearEditDraft(op.id); showToast({ text: 'Using the copy already in Notion' }); load() },
    keepAsDraft: (op) => {
      const taken = getClient().withdraw?.(op.tempId)
      if (taken?.entry?.date) {
        saveDraft(taken.entry.date, { id: null, ...taken.entry })
        showToast({ text: 'Kept as a draft — finish it from the list' })
      }
      setDraftTick(t => t + 1)
      load()
    },
    // Another device filled that day first: open the delight that's there with this one's
    // text added below it. The queued copy goes only once that save succeeds.
    mergeInto: (op) => {
      const remote = entries.find(e => e.id === op.remote?.id) || op.remote
      if (!remote) return
      const joined = [remote.entry, op.entry?.entry].filter(t => t && t.trim()).join('\n\n')
      const union = (a, b) => [...new Set([...(a || []), ...(b || [])])]
      setSaveError('')
      openFocus({
        kind: 'edit',
        initial: { ...remote, entry: joined, tags: union(remote.tags, op.entry?.tags), people: union(remote.people, op.entry?.people) },
        base: remote,
        mergeOp: op.tempId,
      })
    },
    discard: (op) => { getClient().withdraw?.(op.tempId); showToast({ text: 'Offline change discarded' }); load() },
  }

  // Export reads the photos afresh: Notion's links expire within the hour, so the list is
  // refreshed first when online, and the photos are fetched a couple at a time (the relay
  // allows 20 requests in 10 s). Progress shows in the status line under the bar.
  async function handleExport(kind = 'html') {
    if (exportStatus?.busy) return
    // Markdown and JSON are built from what is on screen: no requests, done at once.
    if (kind === 'markdown' || kind === 'json') {
      try {
        const r = kind === 'markdown' ? downloadMarkdown(entries) : downloadJson(entries)
        setExportStatus({ busy: false, text: `Exported ${r.entries} ${r.entries === 1 ? 'delight' : 'delights'} as ${kind === 'markdown' ? 'Markdown' : 'JSON'}. Photos are named in it; the HTML export keeps the pictures.` })
      } catch (err) {
        setExportStatus({ busy: false, text: `Export failed: ${err?.message || 'unknown error'}` })
      }
      return
    }
    setExportStatus({ busy: true, text: 'Preparing export…' })
    try {
      let list = entries
      if (live && navigator.onLine !== false) list = (await load()) || entries
      const result = await downloadJournal(list, {
        onProgress: ({ done, total }) => setExportStatus({ busy: true, text: `Preparing export… photo ${done} of ${total}` }),
      })
      const missing = result?.missingPhotos || 0
      setExportStatus({
        busy: false,
        text: `Exported ${result?.entries ?? list.length} delights${result?.photos ? ` with ${result.photos} photos` : ''}.${missing ? ` ${missing} ${missing === 1 ? 'photo' : 'photos'} could not be fetched and are left out.` : ''}`,
      })
    } catch (err) {
      setExportStatus({ busy: false, text: `Export failed: ${err?.message || 'unknown error'}` })
    }
  }

  function onSettingsChanged() {
    const now = isLive()
    setLive(now)
    load()
    showToast({ text: now ? 'Notion settings saved — loading your journal' : 'Disconnected — showing the demo journal' })
  }

  return (
    <>
      {/* The masthead belongs to the list. Over an open delight or the editor it only
          pushed the page a third of the way down a phone screen. */}
      {!focus && (
        <header className="masthead">
          <div className="container">
            <div className="eyebrow">a daily practice of attention</div>
            <h1>Journal of <em>Delights</em></h1>
            <p className="blurb">One small thing, noticed closely and written down. Not a good day required — just an act of attention.</p>
          </div>
        </header>
      )}

      <MenuBar
        view={view}
        onView={chooseView}
        query={query}
        scope={scope}
        onQuery={setQuery}
        onScope={setScope}
        onToday={openToday}
        onStats={() => setShowStats(true)}
        onExport={() => setShowExport(true)}
        onSettings={() => setShowSettings(true)}
        themeMode={modeOf(preset)}
        themeName={presetById(preset).name}
        onCycleTheme={() => { const next = nextPreset(preset); setPresetState(next); showToast({ text: `Theme: ${presetById(next).name}` }) }}
      />

      <main>
        <div className="container">
          {!live && !focus && (
            <div className="banner">
              <span><b>Demo mode.</b> These are sample delights on this device. Connect Notion to keep your own.</span>
              <button onClick={() => setShowSettings(true)}>Connect</button>
            </div>
          )}
          {live && offline && !focus && (
            <div className="banner offline">
              <span><b>Offline.</b> Showing your last synced delights — anything you write now saves here and syncs to Notion when you’re back.</span>
            </div>
          )}
          {!focus && !loading && view === 'list' && !searching && <FirstRunHint />}
          {live && !focus && <SyncBanner status={sync} offline={offline} actions={syncActions} />}
          {exportStatus && !focus && (
            <div className="banner export-status" role="status">
              <span>{exportStatus.text}</span>
              {!exportStatus.busy && <button type="button" onClick={() => setExportStatus(null)}>Dismiss</button>}
            </div>
          )}
          {loadError && <div className="error-note" aria-live="polite">{loadError}</div>}
          {searching && !focus && view === 'list' && (
            <p className="search-hint">
              <code>#tag</code> <code>@person</code> <code>"exact phrase"</code> <code>-not</code> <code>year:2025</code> <code>after:2025-03</code> <code>before:2025-09</code> — combine freely
              {isSavedSearch(query, scope)
                ? <button type="button" className="hint-btn" aria-pressed="true" onClick={() => { setSaved(removeSavedSearch(query, scope)); showToast({ text: 'Search forgotten' }) }}>Saved · forget it</button>
                : <button type="button" className="hint-btn" aria-pressed="false" onClick={() => { setSaved(saveSearch(query, scope)); showToast({ text: 'Search saved — it’s above the list when the search is empty' }) }}>Save this search</button>}
            </p>
          )}

          {focus?.kind === 'edit' ? (
            <EntryEditor
              initial={focus.initial}
              entries={entries}
              saving={saving}
              error={saveError}
              offline={offline}
              onSave={handleSave}
              onSaveDraft={keepDraft}
              onCancel={closeEditor}
              onOpenExisting={(e) => { setSaveError(''); setFocus({ kind: 'view', entry: e }) }}
              onOnThisDay={(key) => setOnThisDay(key)}
              backRef={editorBackRef}
              conflict={conflict}
              onUseTheirs={async () => {
                // Their copy is read; the edit stays on this device (the editor's own
                // edit draft) and is offered back next time the delight is edited.
                const id = focus.initial.id
                setConflict(null)
                const list = await load()
                const theirs = (list || entries).find(e => e.id === id) || conflict?.remote
                setFocus(theirs ? { kind: 'view', entry: theirs } : null)
              }}
            />
          ) : focus?.kind === 'view' ? (
            <EntryView
              entry={viewing}
              entries={entries}
              index={index}
              onStale={onStalePhoto}
              onBack={() => setFocus(null)}
              onEdit={(e) => { setSaveError(''); setConflict(null); setFocus({ kind: 'edit', initial: e }) }}
              onChip={filterByChip}
              onOnThisDay={(key) => setOnThisDay(key)}
              prev={pager?.prev}
              next={pager?.next}
              position={pager?.position}
              count={pager?.count}
              onGo={(e) => setFocus({ kind: 'view', entry: e })}
              paging={!showSettings && !showStats && !showExport && !onThisDay}
            />
          ) : loading && entries.length === 0 ? (
            // Only the first load shows a placeholder. A refresh (tab regained focus,
            // back online) happens behind the list already on screen — swapping it out
            // reset the scroll and flashed the whole page.
            <div className="loading"><p>Gathering your delights…</p></div>
          ) : view === 'list' ? (
            <>
            {!searching && <SavedSearches saved={saved} onRun={(s) => { setScope(s.scope || 'all'); setQuery(s.query); listScrollRef.current = 0 }} onRemove={(s) => { setSaved(removeSavedSearch(s.query, s.scope)); showToast({ text: 'Saved search removed', undo: () => setSaved(saveSearch(s.query, s.scope || 'all')) }) }} />}
            <ListView
              entries={filtered}
              total={entries.length}
              drafts={searching ? [] : drafts}
              onResumeDraft={resumeDraft}
              onDiscardDraft={removeDraft}
              onOpen={(e) => openView(e, listOrder)}
              onChip={filterByChip}
              emptyMessage={searching ? 'Nothing matches that search.' : undefined}
              query={searching ? query : ''}
              thread={threadInfo?.thread}
              threadLabel={threadInfo?.label}
              onStale={onStalePhoto}
            />
            </>
          ) : view === 'rediscover' ? (
            <RediscoverView
              entries={entries}
              index={index}
              onOpen={(e, order) => openView(e, order)}
              onSearch={searchFor}
              onStale={onStalePhoto}
              onWritten={load}
            />
          ) : view === 'calendar' ? (
            <CalendarView
              entries={filtered}
              onOpenEntry={(e) => openView(e, dateOrder)}
              onNewOn={openNew}
            />
          ) : (
            <YearView
              entries={filtered}
              onOpenEntry={(e) => openView(e, dateOrder)}
              onNewOn={openNew}
            />
          )}
        </div>
      </main>

      <footer className="foot">
        <div className="container">
          based on Ross Gay’s <a href="https://www.rossgay.net/the-book-of-delights" target="_blank" rel="noopener"><em>The Book of Delights</em></a>
        </div>
      </footer>

      {showSettings && (
        <SettingsModal
          preset={preset}
          onSetPreset={setPresetState}
          onClose={() => setShowSettings(false)}
          onChanged={onSettingsChanged}
        />
      )}
      {showExport && <ExportModal count={entries.length} onExport={handleExport} onClose={() => setShowExport(false)} />}
      {showStats && <StatsModal entries={entries} onClose={() => setShowStats(false)} onChip={filterByChip} />}
      {onThisDay && <OnThisDayModal entries={entries} dateKey={onThisDay} onClose={() => setOnThisDay(null)} />}

      {/* One live region for every status message, always mounted so a screen reader
          hears the first one too. */}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className="toast">
            <span>{toast.text}</span>
            {toast.undo && (
              <button type="button" className="toast-undo" onClick={() => { const fn = toast.undo; setToast(null); fn() }}>Undo</button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
