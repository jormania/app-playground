import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ThreadList from './ThreadList.jsx'
import WovenFold from './WovenFold.jsx'
import QuickAdd from './QuickAdd.jsx'
import { DragProvider } from '../lib/dragContext.jsx'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { RhythmIcon } from './icons.jsx'
import { groupByWeek, orderForNew, moveRanks, collectSkeins, dateKey, startOfWeek, matchesQuery, splitRhythmThreads, rhythmTemplateHeatRanks, rhythmTemplates } from '../lib/model.js'
import { pendingRepeats, settleForWeek } from '../lib/drafts.js'
import { pendingRhythms, settleRhythmForWeek } from '../lib/rhythm.js'
import styles from './WeekView.module.css'

// Weekly view: the week warped across seven days, plus the distaff — a backlog
// rail of unspun (day-less) threads to pull onto a day. Same threads as Skeins
// view; here they're grouped by day. Each column is its own heat-dyed stack, a
// drop target for cross-column drag, and honours the search + focus toggles.
// Rhythm threads (from any flagged skein) sit in a tinted block at the top of
// each day column. The distaff never shows rhythm threads — they belong to the
// cast, not the backlog.
export default function WeekView({
  threads, days, actions, filters, weekLabel, onPrevWeek, onNextWeek, onThisWeek, isThisWeek,
  rhythms, rhythmSkeinNames, onEditInRhythm, onGoToDay, castTick: outerCastTick = 0,
}) {
  const { t } = useLexicon()
  const { columns, backlog, later } = groupByWeek(threads, days)
  const todayKey = dateKey(new Date())
  const weekStartDate = days[0].date
  const weekStartKey = days[0].key
  const thisMondayKey = dateKey(startOfWeek(new Date()))
  // Casting offers are for this week and weeks ahead only (LOOM_AUDIT.md P1-6):
  // a past week is history, and casting onto it only adds debt to Re-warp.
  const canCast = weekStartKey >= thisMondayKey
  const [castTick, setCastTick] = useState(0)
  const [longPress, setLongPress] = useState(null)
  const lpTimer = useRef(null)
  const lpSkein = useRef(null)
  const warpRef = useRef(null)
  const todayRef = useRef(null)
  const topScrollRef = useRef(null)
  const isSyncingRef = useRef(false) // breaks the scroll<->scroll feedback loop between the two bars
  const [warpScrollWidth, setWarpScrollWidth] = useState(0)
  const [shownDay, setShownDay] = useState(0) // the day strip's current column (phones/tablets)

  // Snap the horizontally-scrolling Warp to today's column on open — both on
  // first mount and whenever the current week comes back into view (prev/next
  // navigation, or the "back to this warp" label). On any other week there's no
  // today column to find, so this is a no-op. Nudges ONLY the Warp strip's own
  // horizontal scroll (via getBoundingClientRect, not scrollIntoView) — a day
  // column is often taller than the viewport, and scrollIntoView's vertical
  // "nearest" alignment was also dragging the whole PAGE down to bring the
  // column's bottom into view, shoving the header off-screen. Desktop's
  // 7-track row layout doesn't scroll-snap, but this is harmless there too.
  useEffect(() => {
    if (isThisWeek && warpRef.current && todayRef.current) {
      const warpRect = warpRef.current.getBoundingClientRect()
      const todayRect = todayRef.current.getBoundingClientRect()
      warpRef.current.scrollLeft += todayRect.left - warpRect.left
    }
  }, [weekStartKey, isThisWeek])

  // A duplicate horizontal scrollbar, mirrored above the day columns: the
  // Warp's own native one sits at the bottom of whatever its tallest column
  // renders to, which on a laptop with a full day can be well below the fold —
  // so switching days means scrolling all the way down first just to reach it.
  // Tracks the Warp's scrollWidth (driven by the day-column count and the
  // viewport breakpoint, not by task content, so a resize is the only thing
  // that actually moves it), keeps both bars' scrollLeft in lockstep with
  // native listeners (React's synthetic onScroll silently never fired here —
  // scroll doesn't bubble and apparently didn't get picked up on this node
  // either; addEventListener is also the right tool regardless, since a
  // scroll-sync handler runs every frame and doesn't need React's overhead),
  // and starts the mirror at whatever position the snap-to-today effect above
  // already put the Warp at, so the two don't open out of sync.
  useEffect(() => {
    const warp = warpRef.current
    const topScroll = topScrollRef.current
    if (!warp || !topScroll) return undefined

    const measure = () => setWarpScrollWidth(warp.scrollWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(warp)

    topScroll.scrollLeft = warp.scrollLeft

    const onWarpScroll = () => {
      if (isSyncingRef.current) { isSyncingRef.current = false; return }
      isSyncingRef.current = true
      topScroll.scrollLeft = warp.scrollLeft
    }
    const onTopScroll = () => {
      if (isSyncingRef.current) { isSyncingRef.current = false; return }
      isSyncingRef.current = true
      warp.scrollLeft = topScroll.scrollLeft
    }
    warp.addEventListener('scroll', onWarpScroll, { passive: true })
    topScroll.addEventListener('scroll', onTopScroll, { passive: true })

    return () => {
      observer.disconnect()
      warp.removeEventListener('scroll', onWarpScroll)
      topScroll.removeEventListener('scroll', onTopScroll)
    }
  }, [days])

  // The day strip follows the board: whichever column's left edge is nearest
  // the board's own left edge is the day "shown".
  useEffect(() => {
    const warp = warpRef.current
    if (!warp) return undefined
    const onScroll = () => {
      const cols = [...warp.children]
      if (!cols.length) return
      const left = warp.getBoundingClientRect().left
      let best = 0
      let bestDist = Infinity
      cols.forEach((c, i) => {
        const d = Math.abs(c.getBoundingClientRect().left - left)
        if (d < bestDist) { best = i; bestDist = d }
      })
      setShownDay(best)
    }
    onScroll()
    warp.addEventListener('scroll', onScroll, { passive: true })
    return () => warp.removeEventListener('scroll', onScroll)
  }, [days])

  const jumpToDay = useCallback((i) => {
    const warp = warpRef.current
    const col = warp?.children[i]
    if (!warp || !col) return
    warp.scrollLeft += col.getBoundingClientRect().left - warp.getBoundingClientRect().left
    setShownDay(i)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const repeats = useMemo(() => pendingRepeats(weekStartKey), [weekStartKey, castTick, outerCastTick])

  // Rhythm banner: returns unsettled rhythms for this week, or [] if all settled.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pendingRhythmsList = useMemo(() => pendingRhythms(weekStartKey), [weekStartKey, castTick])
  const hasPendingRhythm = pendingRhythmsList.length > 0

  // Total canonical thread count across all pending rhythms (for banner text).
  // Counted with the same template definition the cast uses (rhythmTemplates).
  const rhythmCount = useMemo(() => {
    if (!hasPendingRhythm || !rhythmSkeinNames.size) return 0
    let n = 0
    for (const name of rhythmSkeinNames) n += rhythmTemplates(threads, name, thisMondayKey).length
    return n
  }, [threads, rhythmSkeinNames, hasPendingRhythm, thisMondayKey])

  // Fixed heat rank per (skein, title) rhythm thread, matching the Skeins
  // view's own template order — every day-instance of the same thread paints
  // the same colour, regardless of its position within that day's block.
  const rhythmHeatRanks = useMemo(
    () => rhythmTemplateHeatRanks(threads, rhythmSkeinNames, weekStartKey),
    [threads, rhythmSkeinNames, weekStartKey],
  )

  function addToDay(dayKey, title) {
    const group = threads.filter(th => th.day === dayKey)
    actions.capture({ title, skein: null, day: dayKey, order: orderForNew(group) })
  }

  // Long-press handlers for rhythm threads — long-press (400ms) opens the
  // "Edit in rhythm" context menu anchored to the pointer position.
  const startLongPress = useCallback((e, skeinName) => {
    if (e.button > 0) return
    lpSkein.current = skeinName
    const { clientX: x, clientY: y } = e
    lpTimer.current = setTimeout(() => setLongPress({ x, y }), 400)
  }, [setLongPress])
  const cancelLongPress = useCallback(() => clearTimeout(lpTimer.current), [])
  // The menu takes focus when it opens and closes on Escape or a tap outside.
  const lpMenuRef = useRef(null)
  useEffect(() => {
    if (!longPress) return undefined
    lpMenuRef.current?.querySelector('[role="menuitem"]')?.focus()
    const onKey = e => { if (e.key === 'Escape') setLongPress(null) }
    const onDown = e => { if (!lpMenuRef.current?.contains(e.target)) setLongPress(null) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [longPress])
  const commitEditInRhythm = useCallback(() => {
    setLongPress(null)
    if (onEditInRhythm && lpSkein.current) onEditInRhythm(lpSkein.current)
  }, [onEditInRhythm, setLongPress])

  function addToBacklog(title) {
    const group = threads.filter(th => !th.day)
    actions.capture({ title, skein: null, day: null, order: orderForNew(group) })
  }

  function handleDrop({ thread, toMeta, toIndex }) {
    const targetTasks = toMeta.tasks || []
    const { order, renumber } = moveRanks(targetTasks, thread.id, toIndex ?? targetTasks.length, toMeta.full)
    renumber.forEach(r => actions.patchThread(r.id, { order: r.order }))
    const targetDay = toMeta.kind === 'day' ? toMeta.key : null
    actions.moveThread(thread.id, { order, day: targetDay })
  }

  // What an open row offers (ThreadRow's panel): this week's days and the
  // distaff, and every skein. Moves go through actions.moveThread, which says
  // what happened and offers Undo.
  const rowProps = {
    dayOptions: [
      ...days.map(d => ({ key: d.key, label: `${d.label} ${d.dayNum}` })),
      { key: null, label: t('Distaff'), long: `${t('Distaff')} (no day)` },
    ],
    dayCaption: `Day · ${weekLabel}`,
    skeinOptions: collectSkeins(threads),
    onMove: actions.moveThread,
  }
  // A thread from an every-day rhythm is on every day already: moving one would
  // double another day and empty its own, so its open row offers no Day.
  const dailyRhythm = new Set((rhythms || []).filter(r => !r.days).map(r => r.skeinName))
  const rhythmDayOptions = th => (dailyRhythm.has(th.skein) ? undefined : rowProps.dayOptions)

  // Per-group display subset, honouring search and the woven toggles.
  function view(tasks) {
    const all = tasks.filter(th => matchesQuery(th, filters.query))
    const open = all.filter(th => !th.done)
    const woven = all.filter(th => th.done)
    const main = !filters.showWoven ? open : filters.collapseWoven ? open : all
    const fold = !filters.showWoven ? [] : filters.collapseWoven ? woven : []
    return { main, fold }
  }

  function castRepeat(draft) {
    actions.castDraft(draft, weekStartDate)
    settleForWeek(draft.id, weekStartKey)
    setCastTick(n => n + 1)
  }
  function dismissRepeat(draft) {
    settleForWeek(draft.id, weekStartKey)
    setCastTick(n => n + 1)
  }

  function castRhythm() {
    actions.castRhythm(weekStartDate)
    settleRhythmForWeek(weekStartKey)
    setCastTick(n => n + 1)
  }
  function dismissRhythm() {
    settleRhythmForWeek(weekStartKey)
    setCastTick(n => n + 1)
  }

  const multiRhythm = (rhythms?.length ?? 0) > 1

  return (
    <DragProvider onDrop={handleDrop}>
      <div className={styles.view}>
        <div className={styles.weekNav}>
          <button type="button" className={styles.navBtn} onClick={onPrevWeek} aria-label="Previous warp">‹</button>
          <button
            type="button"
            className={`${styles.weekLabel} ${isThisWeek ? styles.current : ''}`}
            onClick={onThisWeek}
            title="Back to this warp"
          >{weekLabel}</button>
          <button type="button" className={styles.navBtn} onClick={onNextWeek} aria-label="Next warp">›</button>
        </div>

        {/* Rhythm cast offer */}
        {canCast && hasPendingRhythm && rhythmCount > 0 && (
          <div className={styles.rhythmOffer}>
            <span className={styles.rhythmOfferIcon}><RhythmIcon /></span>
            <span className={styles.rhythmOfferText} title={t(multiRhythm ? 'rhythmsBanner' : 'rhythmBanner')}>
              {t(multiRhythm ? 'Rhythms' : 'Rhythm')}:{' '}
              <span className={styles.rhythmOfferCount}>{rhythmCount} {rhythmCount === 1 ? t('thread') : t('threads')}</span>
            </span>
            <span className={styles.repeatBtns}>
              <button type="button" className={styles.repeatCast} onClick={castRhythm} aria-label={`${t('castRhythm')}: ${rhythmCount} ${rhythmCount === 1 ? t('thread') : t('threads')}`}>{t('castShort')}</button>
              <button type="button" className={styles.repeatSkip} onClick={dismissRhythm} aria-label="Not this week" title="Not this week">✕</button>
            </span>
          </div>
        )}

        {canCast && repeats.length > 0 && (
          <div className={styles.repeats}>
            {repeats.map(d => (
              <div key={d.id} className={styles.repeat}>
                <span className={styles.repeatText} title={`“${d.name}” repeats every week`}>Weekly {t('draft')}: “{d.name}”</span>
                <span className={styles.repeatBtns}>
                  <button type="button" className={styles.repeatCast} onClick={() => castRepeat(d)} aria-label={`${t('castDraft')}: “${d.name}”`}>{t('castShort')}</button>
                  <button type="button" className={styles.repeatSkip} onClick={() => dismissRepeat(d)} aria-label="Not this week" title="Not this week">✕</button>
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Mirrors the Warp's own bottom scrollbar — same width, same scroll
            position — so switching days doesn't require scrolling past a tall
            column first. Desktop-only (see .topScroll's media query); mobile's
            scroll-snap swipe already handles day-to-day navigation. */}
        <nav className={styles.dayStrip} aria-label="Days of this week">
          {columns.map((col, i) => {
            const open = col.tasks.filter(th => !th.done).length
            const isToday = col.key === todayKey
            return (
              <button
                key={col.key}
                type="button"
                className={`${styles.stripDay} ${isToday ? styles.stripToday : ''}`}
                aria-current={shownDay === i ? 'true' : undefined}
                aria-label={`${col.label} ${col.dayNum}${isToday ? ', today' : ''}: ${open} open`}
                onClick={() => jumpToDay(i)}
              >
                <span aria-hidden="true">{col.label.slice(0, 2)}</span>
                <span className={styles.stripCount} aria-hidden="true">{open || ''}</span>
              </button>
            )
          })}
        </nav>

        <div className={styles.topScroll} ref={topScrollRef} aria-hidden="true">
          <div style={{ width: warpScrollWidth, height: 1 }} />
        </div>

        <div className={styles.warp} ref={warpRef}>
          {columns.map(col => {
            // Split rhythm threads (from any rhythm skein) off the RAW day list
            // first, then apply the show/fold view to each half separately. Doing
            // it in the other order (view() first, split second) let a day's
            // rhythm block vanish — fold and all — the moment every rhythm thread
            // on it was woven: view() had already routed them into the outer
            // fold bucket before the split ever saw them, so the rhythm-only
            // view() call downstream started from an empty array.
            const { rhythm: rawRhythm, rest: rawRest } = splitRhythmThreads(col.tasks, rhythmSkeinNames)
            const { main: rhythmMain, fold: rhythmFold } = view(rawRhythm)
            const { main: rest, fold } = view(rawRest)
            const hasRhythm = rhythmMain.length > 0 || rhythmFold.length > 0

            // The first rhythm skein present in this column (for "Edit in rhythm" menu).
            const firstRhythmSkein = hasRhythm ? rawRhythm[0]?.skein : null

            return (
              <section
                key={col.key}
                ref={col.key === todayKey ? todayRef : undefined}
                className={`${styles.day} ${col.key === todayKey ? styles.today : ''}`}
              >
                <header className={styles.dayHead}>
                  <span className={styles.dayName}>{col.label}</span>
                  <span className={styles.dayNum}>{col.dayNum}</span>
                  {col.tasks.length > 0 && <span className={styles.dayCount}>{col.tasks.length}</span>}
                </header>

                {/* Rhythm block — tinted, long-pressable for "Edit in rhythm". */}
                {hasRhythm && (
                  <div
                    className={styles.rhythmBlock}
                    onPointerDown={e => startLongPress(e, firstRhythmSkein)}
                    onPointerUp={cancelLongPress}
                    onPointerCancel={cancelLongPress}
                    onPointerMove={cancelLongPress}
                  >
                    <ThreadList
                      tasks={rhythmMain}
                      containerId={`day-rhythm:${col.key}`}
                      meta={{ kind: 'day', key: col.key, tasks: rhythmMain, full: rawRhythm }}
                      onReorder={(id, target) => actions.reorderWithin(rhythmMain, id, target, rawRhythm)}
                      onToggle={actions.toggleWoven}
                      onDelete={actions.removeThread}
                      onEdit={actions.editThread}
                      {...rowProps}
                      dayOptions={rhythmDayOptions}
                      rhythmHeatRanks={rhythmHeatRanks}
                    />
                    {rhythmFold.length > 0 && (
                      <WovenFold
                        tasks={rhythmFold}
                        {...rowProps}
                        dayOptions={rhythmDayOptions}
                        onToggle={actions.toggleWoven}
                        onDelete={actions.removeThread}
                        onEdit={actions.editThread}
                      />
                    )}
                  </div>
                )}

                {/* Non-rhythm threads. */}
                <ThreadList
                  tasks={rest}
                  heatGroup={rawRest}
                  containerId={`day:${col.key}`}
                  meta={{ kind: 'day', key: col.key, tasks: rest, full: rawRest }}
                  onReorder={(id, target) => actions.reorderWithin(rest, id, target, rawRest)}
                  onToggle={actions.toggleWoven}
                  onDelete={actions.removeThread}
                  onEdit={actions.editThread}
                  {...rowProps}
                />
                <WovenFold
                  tasks={fold}
                  {...rowProps}
                  onToggle={actions.toggleWoven}
                  onDelete={actions.removeThread}
                  onEdit={actions.editThread}
                />
                <div className={styles.dayAdd}>
                  <QuickAdd compact placeholder={`Add to ${col.label} ${col.dayNum}…`} onAdd={title => addToDay(col.key, title)} />
                </div>
              </section>
            )
          })}
        </div>

        {/* Distaff — rhythm threads are excluded; they belong to the cast. */}
        <section className={styles.distaff}>
          <header className={styles.distaffHead}>
            <h2 className={styles.distaffTitle}>{t('Distaff')}</h2>
            <span className={styles.distaffSub}>{t('distaffSub')}</span>
          </header>
          {(() => {
            const nonRhythmBacklog = backlog.filter(th => !rhythmSkeinNames.has(th.skein))
            const { main, fold } = view(nonRhythmBacklog)
            return (
              <>
                <ThreadList
                  tasks={main}
                  heatGroup={nonRhythmBacklog}
                  containerId="backlog"
                  meta={{ kind: 'backlog', tasks: main, full: nonRhythmBacklog }}
                  onReorder={(id, target) => actions.reorderWithin(main, id, target, nonRhythmBacklog)}
                  onToggle={actions.toggleWoven}
                  onDelete={actions.removeThread}
                  onEdit={actions.editThread}
                  {...rowProps}
                />
                <WovenFold
                  tasks={fold}
                  {...rowProps}
                  onToggle={actions.toggleWoven}
                  onDelete={actions.removeThread}
                  onEdit={actions.editThread}
                />
              </>
            )
          })()}
          <div className={styles.dayAdd}>
            <QuickAdd compact placeholder={`Add to ${t('distaff')}…`} onAdd={addToBacklog} />
          </div>
          {later.length > 0 && onGoToDay && (
            <button type="button" className={styles.laterLink} onClick={() => onGoToDay(later[0].day)}>
              Later: {later.length} {later.length === 1 ? t('thread') : t('threads')} on weeks ahead →
            </button>
          )}
        </section>
      </div>

      {/* Long-press context menu — "Edit in rhythm" */}
      {longPress && (
        <div
          ref={lpMenuRef}
          className={styles.lpMenu}
          style={{ top: Math.min(longPress.y, window.innerHeight - 64), left: Math.min(longPress.x, window.innerWidth - 220) }}
          role="menu"
          aria-label="Rhythm"
        >
          <button type="button" className={styles.lpItem} role="menuitem" onClick={commitEditInRhythm}>
            <RhythmIcon />
            Edit in rhythm
          </button>
          <button type="button" className={styles.lpDismiss} onClick={() => setLongPress(null)} aria-label="Dismiss">✕</button>
        </div>
      )}
    </DragProvider>
  )
}
