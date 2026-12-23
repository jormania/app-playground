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
import FirstRunHint from './components/FirstRunHint.jsx'
import VerbBar from './components/VerbBar.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import RewarpRitual from './components/RewarpRitual.jsx'
import DraftsModal from './components/DraftsModal.jsx'
import RhythmHistoryModal from './components/RhythmHistoryModal.jsx'
import TrashModal from './components/TrashModal.jsx'
import PlanRitual from './components/PlanRitual.jsx'
import { SyncBanner } from '../shared/SyncBanner'
import { useOnline } from '../shared/useOnline'
import styles from './App.module.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
// "Mon 22 Dec" for a day key.
function dayName(key) {
  const [y, m, d] = String(key).split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return `${WEEKDAY[date.getDay()]} ${d} ${MONTHS[m - 1]}`
}
// Long titles are cut in the status line, never wrapped across it.
function clip(text, n = 40) {
  const s = String(text || '')
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}
function count(n, one, many) { return `${n} ${n === 1 ? one : many}` }
// "Unravel" → "Unravelled", "Delete" → "Deleted".
function pastTense(verb) { return verb.endsWith('e') ? `${verb}d` : `${verb}led` }

function weekLabel(anchor) {
  const start = startOfWeek(anchor)
  const end = addDays(start, 6)
  const sameMonth = start.getMonth() === end.getMonth()
  const left = sameMonth ? `${start.getDate()}` : `${start.getDate()} ${MONTHS[start.getMonth()]}`
  return `${left} – ${end.getDate()} ${MONTHS[end.getMonth()]}`
}

export default function App() {
  // useLoom's good news (an offline queue landing) goes through notify, which is
  // made below; the ref bridges the order.
  const noticeRef = useRef(null)
  const loom = useLoom({ onNotice: msg => noticeRef.current?.(msg) })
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
  const online = useOnline()

  // The status line: one brief sentence for what just happened — added, moved,
  // woven, renamed, synced — with Undo where it can be undone. A new one
  // replaces the last, so quick work never piles up a stack; deletions keep
  // their own toasts (offerUndo) so no Undo is lost to the next action.
  const infoToast = useRef(null)
  const notify = useCallback((message, undo) => {
    if (infoToast.current) toasts.dismiss(infoToast.current)
    infoToast.current = toasts.push({
      message,
      ...(undo ? { actionLabel: 'Undo', onAction: undo } : {}),
    })
  }, [toasts])
  // Background news (an offline queue landing) gets its own toast, so it never
  // takes the Undo off the message for what the user just did.
  noticeRef.current = message => toasts.push({ message })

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
      actionLabel: 'Undo',
      onAction: () => { items.forEach(({ thread, removal }) => reravelOne(thread, removal)) },
    })
  }, [toasts, reravelOne])

  const removeWithUndo = useCallback((id) => {
    const thread = loom.threads.find(x => x.id === id)
    const removal = loom.removeThread(id)
    if (thread) offerUndo([{ thread, removal }], `${pastTense(t('Unravel'))} “${clip(thread.title)}”`)
  }, [loom, offerUndo, t])

  // Where a thread is, in words: "Mon 22 Dec", "the distaff", "Hearth".
  const placeOf = useCallback(({ day, skein }, prefer = 'day') => {
    const dayText = day ? dayName(day) : t('distaff')
    if (prefer === 'skein') return skein || `no ${t('skein')}`
    return dayText
  }, [t])

  // Move a thread to another day and/or skein (the open row, a drag across
  // columns, Re-warp): it goes to the cool end of where it lands unless an
  // order is given, and the status line says where it went, with Undo.
  const moveThread = useCallback((id, patch, { quiet = false } = {}) => {
    const th = loom.threads.find(x => x.id === id)
    if (!th) return
    const next = { ...patch }
    const dayChanged = 'day' in next && (next.day || null) !== (th.day || null)
    const skeinChanged = 'skein' in next && (next.skein || null) !== (th.skein || null)
    if (!dayChanged) delete next.day
    if (!skeinChanged) delete next.skein
    if (!dayChanged && !skeinChanged) { if ('order' in next) loom.patchThread(id, { order: next.order }); return }
    if (!('order' in next)) {
      const day = dayChanged ? next.day : th.day
      const group = day
        ? loom.threads.filter(x => x.day === day && x.id !== id)
        : loom.threads.filter(x => !x.day && x.id !== id && (x.skein || null) === ((skeinChanged ? next.skein : th.skein) || null))
      next.order = orderForNew(group)
    }
    const before = { day: th.day || null, skein: th.skein || null, order: th.order }
    loom.patchThread(id, next)
    if (quiet) return
    const to = dayChanged && skeinChanged
      ? `${placeOf(next, 'skein')}, ${placeOf(next)}`
      : dayChanged ? placeOf(next) : placeOf(next, 'skein')
    notify(`Moved “${clip(th.title)}” to ${to}`, () => loom.patchThread(id, before))
  }, [loom, notify, placeOf])

  // A drag-and-drop lands here: the re-spacing of its new neighbours, then the
  // move. A day or skein change says so with Undo (moveThread); a reorder in
  // place used to be silent, so a slip of the thumb went unnoticed. It now says
  // so too, and Undo puts every order it touched back.
  const dropThread = useCallback((id, patch, renumber = []) => {
    const th = loom.threads.find(x => x.id === id)
    if (!th) return
    const dayChanged = 'day' in patch && (patch.day || null) !== (th.day || null)
    const skeinChanged = 'skein' in patch && (patch.skein || null) !== (th.skein || null)
    if (dayChanged || skeinChanged) {
      renumber.forEach(r => loom.patchThread(r.id, { order: r.order }))
      moveThread(id, patch)
      return
    }
    if (patch.order === th.order && renumber.length === 0) return
    const before = [th, ...renumber.map(r => loom.threads.find(x => x.id === r.id)).filter(Boolean)]
      .map(x => ({ id: x.id, order: x.order }))
    renumber.forEach(r => loom.patchThread(r.id, { order: r.order }))
    loom.patchThread(id, { order: patch.order })
    const word = patch.order < th.order ? 'up' : 'down'
    notify(`Moved “${clip(th.title)}” ${word}`, () => before.forEach(b => loom.patchThread(b.id, { order: b.order })))
  }, [loom, moveThread, notify])

  const toggleWoven = useCallback((id, done, { quiet = false } = {}) => {
    const th = loom.threads.find(x => x.id === id)
    loom.toggleWoven(id, done)
    if (quiet || !th) return
    notify(done ? `${t('Woven')}: “${clip(th.title)}”` : `“${clip(th.title)}” is open again`, () => loom.toggleWoven(id, !done))
  }, [loom, notify, t])

  // A draft cast skips what the week already holds (same title, same day) and
  // settles a repeating draft's offer for that week, wherever it was cast from.
  // Returns how many threads it added (0 when every one is already there).
  const castDraft = useCallback((draft, weekStartDate) => {
    const fresh = newThreadsForDraftWeek(draft, weekStartDate, loom.threads)
    fresh.forEach(th => loom.addThread(th))
    settleForWeek(draft.id, dateKey(startOfWeek(weekStartDate)))
    setCastTick(n => n + 1)
    const week = weekLabel(weekStartDate)
    notify(fresh.length > 0
      ? `Added ${count(fresh.length, t('thread'), t('threads'))} from “${draft.name}” to ${week}`
      : `Everything in “${draft.name}” is already on ${week}`)
    return fresh.length
  }, [loom, notify, t])

  // Cast all rhythms: place each rhythm skein's templates onto their allowed
  // days, skipping existing threads (duplication guard in model).
  const castRhythm = useCallback((weekStartDate) => {
    const wDays = weekDays(weekStartDate)
    const fresh = rhythmThreadsForWeek(loom.threads, rhythms, wDays, { fromKey: thisMondayKey })
    fresh.forEach(th => loom.addThread(th))
    notify(fresh.length > 0
      ? `${t('Rhythm')}: added ${count(fresh.length, t('thread'), t('threads'))} to ${weekLabel(weekStartDate)}`
      : `Your ${t('rhythm').toLowerCase()} is already on ${weekLabel(weekStartDate)}`)
    return fresh.length
  }, [loom, rhythms, thisMondayKey, notify, t])

  // Toggle a skein in/out of the rhythm list (persists to localStorage).
  const handleToggleRhythm = useCallback((skeinName) => {
    const was = rhythmSkeinNames.has(skeinName)
    if (was) removeRhythm(skeinName)
    else addRhythm(skeinName, null)
    setRhythms(loadRhythms())
    notify(was
      ? `“${skeinName}” is no longer a ${t('rhythm').toLowerCase()}`
      : `“${skeinName}” is now a ${t('rhythm').toLowerCase()}: it can be added to every day. Pick its days under the name.`)
  }, [rhythmSkeinNames, notify, t])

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
    const list = templateInstances(skeinName, title)
    list.forEach(th => loom.patchThread(th.id, patch))
    if (patch.title && list.length) notify(`Renamed “${clip(title)}” to “${clip(patch.title)}” on ${count(list.length, 'day', 'days')}`)
  }, [loom, templateInstances, notify])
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
    let next = thread
    if (/[#@]/.test(text)) {
      const p = parseCapture(text, { skeins: collectSkeins(loom.threads) })
      if (p.title) {
        next = { ...thread, title: p.title }
        if ('skein' in p) next.skein = p.skein
        if ('day' in p) next.day = p.day
        if (next.day !== thread.day || next.skein !== thread.skein) {
          const group = next.day
            ? loom.threads.filter(th => th.day === next.day)
            : loom.threads.filter(th => !th.day && (th.skein || null) === (next.skein || null))
          next.order = orderForNew(group)
        }
      }
    }
    const id = loom.addThread(next)
    const where = next.day
      ? (next.skein ? `${next.skein}, ${dayName(next.day)}` : dayName(next.day))
      : (next.skein || t('distaff'))
    notify(`Added “${clip(next.title)}” to ${where}`, () => loom.removeThread(id))
    return id
  }, [loom, notify, t])

  // Editing a thread's text: the same #skein / @day marks move it. Returns the
  // title as saved, without the marks it used.
  const editThread = useCallback((id, text) => {
    const th = loom.threads.find(x => x.id === id)
    if (!th) return undefined
    // Only marks typed in this edit act: a title that already said "#React" or
    // "@mon" (typed in Notion, say) keeps it as text when a typo is fixed.
    const marks = str => (` ${str || ''} `.match(/\s[#@][^\s]+(?=\s)/g) || []).map(m => m.trim())
    const had = new Set(marks(th.title))
    const fresh = marks(text).filter(m => !had.has(m))
    if (fresh.length) {
      const p = parseCapture(fresh.join(' '), { skeins: collectSkeins(loom.threads) })
      const kept = new Set(p.title.split(' ').filter(Boolean)) // marks it didn't understand
      const used = new Set(fresh.filter(m => !kept.has(m)))
      const title = text.split(/\s+/).filter(w => !used.has(w)).join(' ').trim()
      if (title) {
        loom.patchThread(id, { title })
        const move = {}
        if ('skein' in p) move.skein = p.skein
        if ('day' in p) move.day = p.day
        if (Object.keys(move).length) moveThread(id, move)
        return title
      }
    }
    loom.patchThread(id, { title: text })
    notify(`Renamed to “${clip(text)}”`, () => loom.patchThread(id, { title: th.title }))
    return text
  }, [loom, moveThread, notify])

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
  }, [loom.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const actions = useMemo(() => ({
    addThread: loom.addThread,
    capture,
    patchThread: loom.patchThread,
    moveThread,
    dropThread,
    editThread,
    notify,
    removeThread: removeWithUndo,
    toggleWoven,
    castDraft,
    castRhythm,
    patchRhythmTemplate,
    removeRhythmTemplate,
    reorderWithin: (group, id, targetIndex, full) => {
      const { order, renumber } = moveRanks(group, id, targetIndex, full)
      renumber.forEach(r => loom.patchThread(r.id, { order: r.order }))
      loom.patchThread(id, { order })
    },
  }), [loom, capture, moveThread, dropThread, editThread, notify, removeWithUndo, toggleWoven, castDraft, castRhythm, patchRhythmTemplate, removeRhythmTemplate])

  // Jump the Warp to the week holding a day key ("Later: …" in the distaff).
  const goToDay = useCallback((key) => {
    const [y, m, d] = String(key).split('-').map(Number)
    setAnchor(new Date(y, m - 1, d))
  }, [])

  // Rename a skein: every thread in it, its rhythm entry and its place in the
  // manual order follow. A name already in use merges the two.
  const renameSkein = useCallback((from, to) => {
    const merging = loom.threads.some(th => th.skein === to)
    const moved = loom.threads.filter(th => th.skein === from).length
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
    notify(merging
      ? `Merged “${from}” into “${to}” (${count(moved, t('thread'), t('threads'))})`
      : `Renamed “${from}” to “${to}”`)
  }, [loom, rhythms, notify, t])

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
    castDraft(draft, planWeek)
    setDraftsOpen(false)
    setAnchor(planWeek)
    setView('loom')
  }, [castDraft, planWeek, setView])

  const showToolbar = loom.status === 'ready' && prefs.view !== 'tapestry'

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.rule} aria-hidden="true"><span>✦</span></div>
        <h1 className={styles.wordmark}>Loom</h1>
        <p className={styles.tagline}>weave your week, thread by thread</p>
      </header>

      <main className={styles.main}>
        {loom.mode === 'live' && loom.status !== 'loading' && (
          <div className={styles.sync}>
            <SyncBanner offline={!online} offlineNote="This is your board as it was last seen." pending={loom.queued} onRetry={loom.refresh} />
          </div>
        )}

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

        {loom.status === 'ready' && prefs.view !== 'tapestry' && <FirstRunHint />}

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
        notify={notify}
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
        notify={notify}
      />
    </div>
  )
}
