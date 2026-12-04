import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import './journal.css'
import { getClient, isLive, clearDraft, listDrafts, discardDraft, loadPreset, savePreset, applyPreset, nextPreset, modeOf, presetById, THEME_KEY } from './store.js'
import { writeReminderState, previewFromQuery } from './reminders.js'
import { todayKey, findByDate, sortByDateDesc } from './dates.js'
import { filterEntries } from './search.js'
import { downloadJournal } from './exportHtml.js'
import MenuBar from './MenuBar.jsx'
import ListView from './ListView.jsx'
import CalendarView from './CalendarView.jsx'
import YearView from './YearView.jsx'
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
      if (client.sync && navigator.onLine !== false) { try { await client.sync() } catch { /* stays queued */ } }
      const list = await client.listEntries()
      setEntries(list)
      setOffline(Boolean(client.offline))
    } catch (err) {
      setLoadError(err.message || 'Could not load your journal.')
    } finally {
      setLoading(false)
    }
  }, [])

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
    discardDraft(dateKey)
    setDraftTick(t => t + 1)
  }

  function chooseView(v) {
    setView(v)
    setFocus(null)
  }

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

  // Tapping a tag/person chip filters the list by it, from the top: the offset the
  // unfiltered list had means nothing on the filtered one.
  function filterByChip(chipScope, value) {
    setScope(chipScope)
    setQuery(value)
    setView('list')
    listScrollRef.current = 0
    setFocus(null)
  }

  // Leaving the editor. An existing delight goes back to its own view, where Edit was
  // pressed (as in Wanderlist); a new one goes back to where it was started. The editor
  // decides whether it may go: `editorBackRef` holds its answer for the phone's Back —
  // a new delight is kept as a draft, changes to a saved one ask first.
  const editorBackRef = useRef(null)
  function closeEditor() {
    setSaveError('')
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

  async function handleSave({ photoAction, ...entry }) {
    setSaving(true)
    setSaveError('')
    try {
      const client = getClient()
      let saved = entry.id ? await client.updateEntry(entry.id, entry) : await client.createEntry(entry)
      // Photo actions need a real page id, and Notion itself — skip if the text
      // save just got queued offline (saved.pending); nothing to attach to yet.
      if (photoAction && !saved.pending) {
        if (photoAction.type === 'set') saved = await client.attachPhoto(saved.id, { ref: photoAction.ref, name: photoAction.name })
        else if (photoAction.type === 'remove') saved = await client.removePhoto(saved.id)
      }
      clearDraft(entry.date) // saved safely — drop the local draft
      // Refresh from source so Word Count (a Notion formula) reflects the save.
      const list = await client.listEntries()
      setEntries(list)
      const fresh = findByDate(list, saved.date) || saved
      setFocus({ kind: 'view', entry: fresh })
    } catch (err) {
      // Draft is still in localStorage, so nothing is lost — the Save button retries.
      setSaveError(err.message || 'Could not save — your draft is kept locally; try again.')
    } finally {
      setSaving(false)
    }
  }

  function onSettingsChanged() {
    setLive(isLive())
    load()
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
        onExport={() => downloadJournal(entries)}
        onSettings={() => setShowSettings(true)}
        themeMode={modeOf(preset)}
        themeName={presetById(preset).name}
        onCycleTheme={() => setPresetState(nextPreset(preset))}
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
          {loadError && <div className="error-note" aria-live="polite">{loadError}</div>}

          {focus?.kind === 'edit' ? (
            <EntryEditor
              initial={focus.initial}
              entries={entries}
              saving={saving}
              error={saveError}
              offline={offline}
              onSave={handleSave}
              onSaveDraft={closeEditor}
              onCancel={closeEditor}
              onOpenExisting={(e) => { setSaveError(''); setFocus({ kind: 'view', entry: e }) }}
              onOnThisDay={(key) => setOnThisDay(key)}
              backRef={editorBackRef}
            />
          ) : focus?.kind === 'view' ? (
            <EntryView
              entry={focus.entry}
              entries={entries}
              onBack={() => setFocus(null)}
              onEdit={(e) => { setSaveError(''); setFocus({ kind: 'edit', initial: e }) }}
              onChip={filterByChip}
              onOnThisDay={(key) => setOnThisDay(key)}
              prev={pager?.prev}
              next={pager?.next}
              position={pager?.position}
              count={pager?.count}
              onGo={(e) => setFocus({ kind: 'view', entry: e })}
              paging={!showSettings && !showStats && !onThisDay}
            />
          ) : loading && entries.length === 0 ? (
            // Only the first load shows a placeholder. A refresh (tab regained focus,
            // back online) happens behind the list already on screen — swapping it out
            // reset the scroll and flashed the whole page.
            <div className="loading"><p>Gathering your delights…</p></div>
          ) : view === 'list' ? (
            <ListView
              entries={filtered}
              total={entries.length}
              drafts={searching ? [] : drafts}
              onResumeDraft={resumeDraft}
              onDiscardDraft={removeDraft}
              onOpen={(e) => openView(e, listOrder)}
              onChip={filterByChip}
              emptyMessage={searching ? 'Nothing matches that search.' : undefined}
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
      {showStats && <StatsModal entries={entries} onClose={() => setShowStats(false)} onChip={filterByChip} />}
      {onThisDay && <OnThisDayModal entries={entries} dateKey={onThisDay} onClose={() => setOnThisDay(null)} />}
    </>
  )
}
