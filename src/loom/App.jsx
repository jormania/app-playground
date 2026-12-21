import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLoom } from './lib/useLoom.js'
import { useToastStack } from '../ds/components/useToastStack'
import { ConfirmModal } from '../ds/components/Dialogs'
import { useLexicon } from './lib/lexiconContext.jsx'
import { loadViewPrefs, saveViewPrefs } from './lib/store.js'
import {
  weekDays, startOfWeek, addDays, dateKey, moveRanks, orderForNew, collectSkeins,
  carryThreads, newThreadsForDraftWeek, rhythmThreadsForWeek,
} from './lib/model.js'
import { loadRhythms, addRhythm, removeRhythm, setRhythmDays } from './lib/rhythm.js'
import { settleForWeek, loadDrafts, updateDraft } from './lib/drafts.js'
import { parseCapture, sharedText, SHARE_PARAMS } from './lib/capture.js'
import { getConfigPage, onConfigChanged, pullConfig, pushConfig, pushIfCurrent, snapshot } from './lib/configSync.js'
import SkeinView from './components/SkeinView.jsx'
import WeekView from './components/WeekView.jsx'
import Tapestry from './components/Tapestry.jsx'
import Toolbar from './components/Toolbar.jsx'
import VerbBar from './components/VerbBar.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import RewarpRitual from './components/RewarpRitual.jsx'
import DraftsModal from './components/DraftsModal.jsx'
import RhythmHistoryModal from './components/RhythmHistoryModal.jsx'
import TrashModal from './components/TrashModal.jsx'
import PlanRitual from './components/PlanRitual.jsx'
import styles from './App.module.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function weekLabel(anchor) {
  const start = startOfWeek(anchor)
  const end = addDays(start, 6)
  const sameMonth = start.getMonth() === end.getMonth()
  const left = sameMonth ? `${start.getDate()}` : `${start.getDate()} ${MONTHS[start.getMonth()]}`
  return `${left} – ${end.getDate()} ${MONTHS[end.getMonth()]}`
}

export default function App() {
  const loom = useLoom()
  const { t } = useLexicon()
  const [prefs, setPrefs] = useState(loadViewPrefs)
  const [query, setQuery] = useState('')
  const [anchor, setAnchor] = useState(() => new Date())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [rewarpOpen, setRewarpOpen] = useState(false)
  const [draftsOpen, setDraftsOpen] = useState(false)
  const [rhythmHistoryOpen, setRhythmHistoryOpen] = useState(false)
  const [trashOpen, setTrashOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  // rhythms: Array<{ skeinName, days }> — any number of rhythm skeins
  const [rhythms, setRhythms] = useState(loadRhythms)
  const [focusedSkein, setFocusedSkein] = useState(null) // "Edit in rhythm" target
  const [castTick, setCastTick] = useState(0) // bumps when a draft is cast, so banners re-read
  const [confirmTemplate, setConfirmTemplate] = useState(null) // { skein, title, ids }
  const toasts = useToastStack()

  // Synced settings (lib/configSync.js): live mode with a settings page set.
  // Read on load; each local change is pushed a moment later, after checking
  // that no other device wrote meanwhile. Nothing is pushed until a read has
  // succeeded, so a device that couldn't read never overwrites the page.
  const configBlock = useRef(null)
  const [configState, setConfigState] = useState('') // '' | 'synced' | 'error'
  useEffect(() => {
    if (loom.status !== 'ready' || loom.mode !== 'live') return undefined
    const page = getConfigPage()
    const client = loom.getClient()
    if (!page || !client?.readConfigBlock) return undefined
    let cancelled = false
    let timer = null
    let seenAt
    let read = false
    const reloadLocal = () => {
      setRhythms(loadRhythms())
      setPrefs(loadViewPrefs())
      setCastTick(n => n + 1)
    }
    const pull = () => pullConfig(client, page).then(({ blockId, applied, seenAt: at }) => {
      if (cancelled) return undefined
      configBlock.current = blockId
      seenAt = at
      read = true
      setConfigState('synced')
      if (applied) reloadLocal()
      else if (!blockId) {
        return pushConfig(client, page, null).then(id => { configBlock.current = id; seenAt = snapshot().savedAt })
      }
      return undefined
    })
    pull().catch(() => { if (!cancelled) setConfigState('error') })
    const off = onConfigChanged(() => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        try {
          if (!read) { await pull(); return }
          const r = await pushIfCurrent(client, page, seenAt)
          if (cancelled) return
          configBlock.current = r.blockId
          seenAt = r.seenAt
          setConfigState('synced')
          if (r.applied) {
            reloadLocal()
            toasts.push({ message: 'Settings were changed on another device; Loom took those, so your last settings change was not kept.', duration: 7000 })
          }
        } catch {
          if (!cancelled) setConfigState('error')
        }
      }, 1500)
    })
    return () => { cancelled = true; clearTimeout(timer); off() }
  }, [loom.status, loom.mode]) // eslint-disable-line react-hooks/exhaustive-deps

  // Derived: set of rhythm skein names for fast membership checks.
  const rhythmSkeinNames = useMemo(() => new Set(rhythms.map(r => r.skeinName)), [rhythms])

  const setView = useCallback((view) => {
    setPrefs(p => { const next = { ...p, view }; saveViewPrefs(next); return next })
  }, [])
  const setFilter = useCallback((key, val) => {
    if (key === 'query') { setQuery(val); return }
    setPrefs(p => { const next = { ...p, [key]: val }; saveViewPrefs(next); return next })
  }, [])

  const days = useMemo(() => weekDays(anchor), [anchor])
  const isThisWeek = dateKey(startOfWeek(anchor)) === dateKey(startOfWeek(new Date()))

  const thisWeekDays = useMemo(() => weekDays(new Date()), [])
  const thisMondayKey = dateKey(startOfWeek(new Date()))
  const carried = useMemo(
    () => carryThreads(loom.threads, thisMondayKey, { excludeSkeins: rhythmSkeinNames }),
    [loom.threads, thisMondayKey, rhythmSkeinNames],
  )

  const filters = useMemo(
    () => ({ query, showWoven: prefs.showWoven, collapseWoven: prefs.collapseWoven, skeinOrder: prefs.skeinOrder }),
    [query, prefs.showWoven, prefs.collapseWoven, prefs.skeinOrder],
  )

  // Undo (re-ravel). Every delete gets its own toast, so a second delete never
  // takes the first one's undo away (LOOM_AUDIT.md P1-11). Re-ravel brings back
  // the SAME record: from Notion's trash once the delete has landed, out of the
  // outbox if it is still waiting there, or spun anew if the thread never
  // reached Notion at all (its create was still on the way).
  const reravelOne = useCallback(async (thread, removal) => {
    const result = await Promise.resolve(removal)
    if (!result) return
    if (result.queued) {
      if (!loom.unremove(thread)) loom.restoreThread({ ...thread, id: result.id || thread.id }, thread.order)
    } else if (result.discarded) {
      loom.addThread({ title: thread.title, skein: thread.skein, day: thread.day, order: thread.order, done: thread.done })
    } else if (result.ok) loom.restoreThread({ ...thread, id: result.id || thread.id }, thread.order)
  }, [loom])

  const offerUndo = useCallback((items, message) => {
    if (items.length === 0) return
    toasts.push({
      message,
      actionLabel: t('reravel'),
      duration: 6000,
      onAction: () => { items.forEach(({ thread, removal }) => reravelOne(thread, removal)) },
    })
  }, [toasts, t, reravelOne])

  const removeWithUndo = useCallback((id) => {
    const thread = loom.threads.find(x => x.id === id)
    const removal = loom.removeThread(id)
    if (thread) offerUndo([{ thread, removal }], `${t('Thread')} unravelled.`)
  }, [loom, offerUndo, t])

  // A draft cast skips what the week already holds (same title, same day) and
  // settles a repeating draft's offer for that week, wherever it was cast from.
  // Returns how many threads it added (0 when every one is already there).
  const castDraft = useCallback((draft, weekStartDate) => {
    const fresh = newThreadsForDraftWeek(draft, weekStartDate, loom.threads)
    fresh.forEach(th => loom.addThread(th))
    settleForWeek(draft.id, dateKey(startOfWeek(weekStartDate)))
    setCastTick(n => n + 1)
    return fresh.length
  }, [loom])

  // Cast all rhythms: place each rhythm skein's templates onto their allowed
  // days, skipping existing threads (duplication guard in model).
  const castRhythm = useCallback((weekStartDate) => {
    const wDays = weekDays(weekStartDate)
    rhythmThreadsForWeek(loom.threads, rhythms, wDays, { fromKey: thisMondayKey }).forEach(th => loom.addThread(th))
  }, [loom, rhythms, thisMondayKey])

  // Toggle a skein in/out of the rhythm list (persists to localStorage).
  const handleToggleRhythm = useCallback((skeinName) => {
    if (rhythmSkeinNames.has(skeinName)) removeRhythm(skeinName)
    else addRhythm(skeinName, null)
    setRhythms(loadRhythms())
  }, [rhythmSkeinNames])

  // Update the day mask for an existing rhythm skein.
  const handleSetRhythmDays = useCallback((skeinName, days) => {
    setRhythmDays(skeinName, days)
    setRhythms(loadRhythms())
  }, [])

  // Long-press a rhythm thread in WeekView → jump to Skeins with that skein focused.
  const handleEditInRhythm = useCallback((skeinName) => {
    setFocusedSkein(skeinName)
    setView('skeins')
  }, [setView])

  // A rhythm template row in the Skeins view stands for every instance of a
  // recurring thread from this week on, plus its day-less seed. Renaming or
  // deleting it acts on those together, and never on past weeks: history keeps
  // its own record (LOOM_AUDIT.md P0-5). Deleting asks first, with the count,
  // and can be undone as one batch.
  const templateInstances = useCallback((skeinName, title) => loom.threads.filter(th =>
    th.skein === skeinName && th.title === title && (!th.day || th.day >= thisMondayKey)
  ), [loom.threads, thisMondayKey])
  const patchRhythmTemplate = useCallback((skeinName, title, patch) => {
    templateInstances(skeinName, title).forEach(th => loom.patchThread(th.id, patch))
  }, [loom, templateInstances])
  const removeRhythmTemplate = useCallback((skeinName, title) => {
    const ids = templateInstances(skeinName, title).map(th => th.id)
    if (ids.length > 0) setConfirmTemplate({ skein: skeinName, title, ids })
  }, [templateInstances])
  const confirmRemoveTemplate = useCallback(() => {
    const cur = confirmTemplate
    setConfirmTemplate(null)
    if (!cur) return
    const items = cur.ids
      .map(id => loom.threads.find(x => x.id === id))
      .filter(Boolean)
      .map(thread => ({ thread, removal: loom.removeThread(thread.id) }))
    offerUndo(items, `“${cur.title}” unravelled from ${items.length} ${items.length === 1 ? t('thread') : t('threads')}.`)
  }, [confirmTemplate, loom, offerUndo, t])

  // A quick-add line, with its light syntax (#skein, @day) read out of it. A
  // thread moved by a mark goes to the cool end of the group it lands in.
  const capture = useCallback((thread) => {
    const text = thread.title || ''
    if (!/[#@]/.test(text)) return loom.addThread(thread)
    const p = parseCapture(text, { skeins: collectSkeins(loom.threads) })
    if (!p.title) return loom.addThread(thread)
    const next = { ...thread, title: p.title }
    if ('skein' in p) next.skein = p.skein
    if ('day' in p) next.day = p.day
    if (next.day !== thread.day || next.skein !== thread.skein) {
      const group = next.day
        ? loom.threads.filter(th => th.day === next.day)
        : loom.threads.filter(th => !th.day && (th.skein || null) === (next.skein || null))
      next.order = orderForNew(group)
    }
    return loom.addThread(next)
  }, [loom])

  // A thread handed in by link or share sheet (lib/capture.js, sharedText). Taken
  // once the board has loaded, the parameters stripped first so a reload can't
  // add it again; it lands on the distaff unless its own #skein / @day says so.
  const sharedDone = useRef(false)
  useEffect(() => {
    if (loom.status !== 'ready' || sharedDone.current) return
    sharedDone.current = true
    const text = sharedText(window.location.search)
    if (!text) return
    const url = new URL(window.location.href)
    SHARE_PARAMS.forEach(k => url.searchParams.delete(k))
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    capture({ title: text, skein: null, day: null, order: orderForNew(loom.threads.filter(th => !th.day && !th.skein)) })
    toasts.push({ message: `${t('Thread')} added: ${text.length > 60 ? text.slice(0, 57) + '…' : text}`, duration: 4000 })
  }, [loom.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const actions = useMemo(() => ({
    addThread: loom.addThread,
    capture,
    patchThread: loom.patchThread,
    removeThread: removeWithUndo,
    toggleWoven: loom.toggleWoven,
    castDraft,
    castRhythm,
    patchRhythmTemplate,
    removeRhythmTemplate,
    reorderWithin: (group, id, targetIndex, full) => {
      const { order, renumber } = moveRanks(group, id, targetIndex, full)
      renumber.forEach(r => loom.patchThread(r.id, { order: r.order }))
      loom.patchThread(id, { order })
    },
  }), [loom, capture, removeWithUndo, castDraft, castRhythm, patchRhythmTemplate, removeRhythmTemplate])

  // Jump the Warp to the week holding a day key ("Later: …" in the distaff).
  const goToDay = useCallback((key) => {
    const [y, m, d] = String(key).split('-').map(Number)
    setAnchor(new Date(y, m - 1, d))
  }, [])

  // Rename a skein: every thread in it, its rhythm entry and its place in the
  // manual order follow. A name already in use merges the two.
  const renameSkein = useCallback((from, to) => {
    loom.threads.filter(th => th.skein === from).forEach(th => loom.patchThread(th.id, { skein: to }))
    // Saved drafts name skeins too; without this a cast would bring the old one back.
    loadDrafts().forEach(d => {
      if ((d.items || []).some(it => it.skein === from)) {
        updateDraft(d.id, { items: d.items.map(it => (it.skein === from ? { ...it, skein: to } : it)) })
      }
    })
    const entry = rhythms.find(r => r.skeinName === from)
    if (entry) {
      removeRhythm(from)
      if (!rhythms.some(r => r.skeinName === to)) addRhythm(to, entry.days)
      setRhythms(loadRhythms())
    }
    setPrefs(p => {
      const order = (p.skeinOrder || []).map(n => (n === from ? to : n))
      const next = { ...p, skeinOrder: order.filter((n, i) => order.indexOf(n) === i) }
      saveViewPrefs(next)
      return next
    })
  }, [loom, rhythms])

  // Save a new manual drag order for skeins.
  const handleSkeinReorder = useCallback((newOrder) => {
    setPrefs(p => { const next = { ...p, skeinOrder: newOrder }; saveViewPrefs(next); return next })
  }, [])

  // The Plan sheet works on the week on show in the Warp, unless that week is
  // already past: then on this one.
  const planWeek = useMemo(() => {
    const shown = startOfWeek(anchor)
    return dateKey(shown) >= thisMondayKey ? shown : startOfWeek(new Date())
  }, [anchor, thisMondayKey])

  // Drafts sheet → "Add N threads to this week": add them, close the sheet and
  // show the week they landed on, so the result is never out of sight (from
  // Skeins it used to look as if nothing had happened).
  const applyDraft = useCallback((draft) => {
    const added = castDraft(draft, planWeek)
    setDraftsOpen(false)
    setAnchor(planWeek)
    setView('loom')
    toasts.push({
      message: added > 0
        ? `Added ${added} ${added === 1 ? t('thread') : t('threads')} from “${draft.name}” to ${weekLabel(planWeek)}.`
        : `Everything in “${draft.name}” is already on ${weekLabel(planWeek)}.`,
      duration: 4000,
    })
  }, [castDraft, planWeek, setView, toasts, t])

  const showToolbar = loom.status === 'ready' && prefs.view !== 'tapestry'

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.rule} aria-hidden="true"><span>✦</span></div>
        <h1 className={styles.wordmark}>Loom</h1>
        <p className={styles.tagline}>weave your week, thread by thread</p>
      </header>

      <main className={styles.main}>
        {loom.status === 'loading' && (
          <p className={styles.state}>{t('loadingLoom')}</p>
        )}

        {loom.status === 'error' && (
          <div className={styles.errorState}>
            <p>The loom is out of reach.</p>
            <p className={styles.errorMsg}>{loom.error}</p>
            <div className={styles.errorBtns}>
              <button className={styles.retry} onClick={loom.reload}>Try again</button>
              <button className={styles.retry} onClick={() => setSettingsOpen(true)}>Open {t('guild')}</button>
            </div>
          </div>
        )}

        {showToolbar && (
          <Toolbar
            filters={filters}
            setFilter={setFilter}
            carryCount={carried.length}
            onPlan={() => setPlanOpen(true)}
            onDrafts={() => setDraftsOpen(true)}
            hasRhythms={rhythms.length > 0}
            onRhythmHistory={() => setRhythmHistoryOpen(true)}
            onTrash={() => setTrashOpen(true)}
          />
        )}

        {loom.status === 'ready' && (
          prefs.view === 'skeins'
            ? <SkeinView
                threads={loom.threads}
                actions={actions}
                filters={filters}
                onSkeinReorder={handleSkeinReorder}
                rhythms={rhythms}
                rhythmSkeinNames={rhythmSkeinNames}
                onToggleRhythm={handleToggleRhythm}
                onSetRhythmDays={handleSetRhythmDays}
                focusedSkein={focusedSkein}
                onFocusedSkeinClear={() => setFocusedSkein(null)}
                onRenameSkein={renameSkein}
              />
            : prefs.view === 'tapestry'
              ? <Tapestry threads={loom.threads} rhythmSkeinNames={rhythmSkeinNames} />
              : <WeekView
                  threads={loom.threads}
                  days={days}
                  actions={actions}
                  filters={filters}
                  weekLabel={weekLabel(anchor)}
                  isThisWeek={isThisWeek}
                  rhythms={rhythms}
                  rhythmSkeinNames={rhythmSkeinNames}
                  onEditInRhythm={handleEditInRhythm}
                  onGoToDay={goToDay}
                  castTick={castTick}
                  onPrevWeek={() => setAnchor(a => addDays(startOfWeek(a), -7))}
                  onNextWeek={() => setAnchor(a => addDays(startOfWeek(a), 7))}
                  onThisWeek={() => setAnchor(new Date())}
                />
        )}
      </main>

      {/* One persistent live region for every toast, so a screen reader hears
          the first one too (a region that mounts with its message is often
          skipped). Undo toasts stack; the background-write message sits last. */}
      <div className={styles.toasts} role="status" aria-live="polite">
        {toasts.toasts.map(item => (
          <div key={item.id} className={`${styles.toast} ${styles.undoToast}`}>
            <span>{item.message}</span>
            {item.actionLabel && (
              <button type="button" className={styles.undoBtn} onClick={() => { item.onAction?.(); toasts.dismiss(item.id) }}>
                {item.actionLabel}
              </button>
            )}
          </div>
        ))}
        {loom.status === 'ready' && loom.error && (
          <div className={styles.toast}>
            <span>{loom.error}</span>
            <button type="button" className={styles.toastClose} onClick={loom.dismissError} aria-label="Dismiss">×</button>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={!!confirmTemplate}
        title={`Unravel “${confirmTemplate?.title || ''}”?`}
        message={confirmTemplate
          ? `This removes it from ${confirmTemplate.ids.length} ${confirmTemplate.ids.length === 1 ? 'place' : 'places'}: this week onward, and the rhythm itself. Past weeks keep their record. You can undo it for a few seconds after.`
          : ''}
        confirmText="Unravel"
        variant="danger"
        onConfirm={confirmRemoveTemplate}
        onCancel={() => setConfirmTemplate(null)}
      />

      <VerbBar
        view={prefs.view}
        onView={setView}
        mode={loom.mode}
        offline={loom.offline}
        queued={loom.queued}
        saving={loom.saving}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <SettingsModal
        open={settingsOpen}
        mode={loom.mode}
        threads={loom.threads}
        addThread={loom.addThread}
        configState={configState}
        onClose={() => setSettingsOpen(false)}
        onSaved={loom.reload}
      />

      <PlanRitual
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        threads={loom.threads}
        weekStart={planWeek}
        weekStartKey={dateKey(planWeek)}
        weekLabel={weekLabel(planWeek)}
        carried={carried}
        rhythms={rhythms}
        fromKey={thisMondayKey}
        distaffCount={loom.threads.filter(th => !th.day && !th.done && !rhythmSkeinNames.has(th.skein)).length}
        actions={actions}
        onRewarp={() => setRewarpOpen(true)}
        onDrafts={() => setDraftsOpen(true)}
      />

      <RewarpRitual
        open={rewarpOpen}
        carried={carried}
        threads={loom.threads}
        days={thisWeekDays}
        actions={actions}
        onClose={() => setRewarpOpen(false)}
      />

      <DraftsModal
        open={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        threads={loom.threads}
        weekStart={planWeek}
        weekLabel={weekLabel(planWeek)}
        rhythmSkeinNames={rhythmSkeinNames}
        onUse={applyDraft}
      />

      <RhythmHistoryModal
        open={rhythmHistoryOpen}
        onClose={() => setRhythmHistoryOpen(false)}
        threads={loom.threads}
        rhythms={rhythms}
      />

      <TrashModal
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        mode={loom.mode}
        threads={loom.threads}
        listTrashed={loom.listTrashed}
        restoreThread={loom.restoreThread}
      />
    </div>
  )
}
