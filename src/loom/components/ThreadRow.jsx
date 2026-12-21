import { useEffect, useRef, useState } from 'react'
import { heatVar, HEAT_CAP } from '../lib/model.js'
import { useLexicon } from '../lib/lexiconContext.jsx'
import { tap } from '../lib/haptics.js'
import styles from './ThreadRow.module.css'

// One thread. Tactile by design:
//   • swipe RIGHT to weave (complete) · swipe LEFT to unravel (delete)
//   • tap the knot to weave/unweave · tap the title to edit inline
//   • grab the grip to drag-reorder (or focus it and use ↑/↓) — reorder drives
//     the heat colour on the left edge (top = ember, cooling down the group)
// Collapsed, a row is one line: heat edge, knot, title, grip — nothing cryptic
// to decode. Tapping the title OPENS the row into a small panel of labelled
// controls: the title, the Day (this week's days and the distaff), the Skein,
// Delete and Done. Day and skein apply at once; Done or a tap elsewhere saves
// the title. `dayOptions` / `skeinOptions` are omitted where they don't apply
// (a rhythm template row). `assign` is a small read-only badge (the ×N count of
// a rhythm template). `hideWeave` drops the knot and the swipe-right gesture —
// used for a rhythm template row in the Skeins view, which represents every
// cast instance of a recurring thread at once and deliberately has no single
// done/undone state of its own to show.
const SWIPE_THRESHOLD = 72
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// A day outside the offered week, shown as the current choice: "31 Dec".
function shortDate(key) {
  const [, m, d] = String(key).split('-').map(Number)
  return `${d} ${MONTHS[m - 1] || ''}`.trim()
}

export default function ThreadRow({
  thread, index, rankCount, onToggle, onDelete, onEdit,
  onNudge, onDragStart, dragging, assign, hideWeave,
  dayOptions, dayCaption, onMove, skeinOptions,
}) {
  const { t } = useLexicon()
  const [dx, setDx] = useState(0)
  const [armed, setArmed] = useState(false) // past the threshold: lifting now acts
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(thread.title)
  const gesture = useRef(null)
  const rowRef = useRef(null)

  // An open row closes (saving the title) on a tap anywhere outside it.
  useEffect(() => {
    if (!editing) return undefined
    const onDown = e => { if (!rowRef.current?.contains(e.target)) commitEdit() }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  })

  // `index` is the heat rank (null for a woven thread: no dye).
  const rank = thread.done ? null : index
  const heat = heatVar(rank)
  const tail = rank != null && rank > HEAT_CAP
  const heatW = rank != null && !tail ? `${6 - Math.min(rank, 4)}px` : undefined
  const rankText = rank == null ? '' : tail
    ? `Rank ${rank + 1}${rankCount ? ` of ${rankCount}` : ''}, past the top six.`
    : `Rank ${rank + 1}${rankCount ? ` of ${rankCount}` : ''}.`

  function onBodyPointerDown(e) {
    if (editing) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // Never let a swipe start on the row's controls — the grip owns drag-to-move,
    // and the knot / chips / ✂ are taps. Otherwise a leftward grip-drag would cross
    // the swipe-left threshold and unravel the thread mid-move.
    if (e.target.closest('[data-loom-controls]')) return
    // On touch a swipe must cross 40% of the row, so a sideways flick meant for
    // the board (changing day) can't weave or unravel a thread by accident.
    const width = e.currentTarget.offsetWidth || 0
    const threshold = e.pointerType === 'mouse' ? SWIPE_THRESHOLD : Math.max(SWIPE_THRESHOLD, width * 0.4)
    gesture.current = { startX: e.clientX, startY: e.clientY, axis: null, id: e.pointerId, threshold }
  }
  function onBodyPointerMove(e) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const mx = e.clientX - g.startX
    const my = e.clientY - g.startY
    if (!g.axis) {
      if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
        g.axis = 'x'
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      } else if (Math.abs(my) > 8) {
        g.axis = 'y' // vertical — hand it back to the scroller
        gesture.current = null
        setDx(0)
        return
      }
    }
    if (g.axis === 'x') {
      e.preventDefault()
      // A little resistance past the threshold so it feels elastic, not loose.
      const th = g.threshold
      const clamped = Math.abs(mx) > th
        ? Math.sign(mx) * (th + (Math.abs(mx) - th) * 0.35)
        : mx
      setDx(clamped)
      setArmed(Math.abs(mx) > th)
    }
  }
  function onBodyPointerUp(e) {
    const g = gesture.current
    gesture.current = null
    if (!g || g.axis !== 'x') { setDx(0); setArmed(false); return }
    const mx = e.clientX - g.startX
    if (!hideWeave && mx > g.threshold) { tap(10); onToggle(!thread.done) }
    else if (mx < -g.threshold) { tap([6, 30, 10]); onDelete() }
    setDx(0)
    setArmed(false)
  }

  function commitEdit() {
    const next = draft.trim()
    if (next && next !== thread.title) onEdit(next)
    else setDraft(thread.title)
    setEditing(false)
  }
  // Save typed text before a Day or Skein pick moves the row away (it may
  // unmount in its new column, taking an unsaved draft with it).
  // The row can also stay open, so the draft takes the title as it was saved:
  // a "@mon" left in it would be acted on again by the next pick or by Done.
  function saveDraft() {
    const next = draft.trim()
    if (!next || next === thread.title) return
    const saved = onEdit(next)
    setDraft(typeof saved === 'string' ? saved : next)
  }
  function cancelEdit() {
    setDraft(thread.title)
    setEditing(false)
  }

  const revealing = dx > 4 ? 'weave' : dx < -4 ? 'unravel' : null

  return (
    <div
      ref={rowRef}
      className={`${styles.row} ${editing ? styles.open : ''} ${thread.done ? styles.woven : ''} ${dragging ? styles.dragging : ''} ${thread.pending ? styles.pending : ''}`}
    >
      {/* Action hints revealed behind the sliding body */}
      <div className={`${styles.behind} ${revealing ? styles[revealing] : ''} ${armed ? styles.armed : ''}`} aria-hidden="true">
        {!hideWeave && <span className={styles.behindWeave}>✧ {t('weave')}</span>}
        <span className={styles.behindUnravel}>{t('unravel')} ✂</span>
      </div>

      <div
        className={styles.body}
        style={{ transform: `translateX(${dx}px)`, touchAction: 'pan-y' }}
        onPointerDown={onBodyPointerDown}
        onPointerMove={onBodyPointerMove}
        onPointerUp={onBodyPointerUp}
        onPointerCancel={() => { gesture.current = null; setDx(0); setArmed(false) }}
      >
        <span
          className={`${styles.heat} ${tail ? styles.heatTail : ''} ${heat ? '' : styles.heatNone}`}
          style={heat ? { '--heat': heat, '--heat-w': heatW } : undefined}
          aria-hidden="true"
        />
        {rankText && <span className={styles.srOnly}>{rankText}</span>}

        {!hideWeave && (
          <button
            type="button"
            className={styles.knot}
            data-loom-controls
            aria-pressed={thread.done}
            aria-label={thread.done ? `Un${t('weave')} (mark undone)` : `${t('Weave')} (mark done)`}
            onClick={() => { tap(8); onToggle(!thread.done) }}
          >
            <span className={styles.knotDot} />
          </button>
        )}

        <button
          type="button"
          className={styles.title}
          aria-expanded={editing}
          onClick={() => { if (editing) commitEdit(); else { setDraft(thread.title); setEditing(true) } }}
          title={thread.title}
        >
          {thread.title || <span className={styles.untitled}>untitled {t('thread')}</span>}
          <span className={styles.srOnly}>, edit</span>
        </button>

        <div className={styles.trailing} data-loom-controls>
          {assign}
          {onDragStart && (
            <button
              type="button"
              className={styles.grip}
              aria-label="Reorder — drag, or use up and down arrows"
              title="Drag to reorder"
              onPointerDown={e => { if (e.button === 0 || e.pointerType !== 'mouse') { e.stopPropagation(); onDragStart(e) } }}
              onKeyDown={e => {
                if (e.key === 'ArrowUp') { e.preventDefault(); if (onNudge) onNudge(-1) }
                else if (e.key === 'ArrowDown') { e.preventDefault(); if (onNudge) onNudge(1) }
              }}
            >⠿</button>
          )}
        </div>
      </div>

      {editing && (
        <div className={styles.panel} role="group" aria-label={`Edit ${thread.title || t('thread')}`}>
          <input
            className={styles.edit}
            value={draft}
            autoFocus
            aria-label={`${t('Thread')} text`}
            enterKeyHint="done"
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') commitEdit()
              else if (e.key === 'Escape') { e.stopPropagation(); cancelEdit() }
            }}
          />
          {dayOptions && (
            <div className={styles.field}>
              <span className={styles.fieldLabel}>{dayCaption || 'Day'}</span>
              <div className={styles.choices}>
                {(thread.day && !dayOptions.some(d => d.key === thread.day)
                  ? [{ key: thread.day, label: shortDate(thread.day) }, ...dayOptions]
                  : dayOptions).map(d => {
                  const here = (thread.day || null) === d.key
                  return (
                    <button
                      key={d.key || 'distaff'}
                      type="button"
                      className={`${styles.choice} ${here ? styles.choiceOn : ''}`}
                      aria-pressed={here}
                      aria-label={d.long || d.label}
                      onClick={() => { if (!here) { tap(8); saveDraft(); onMove({ day: d.key }) } }}
                    >{d.label}</button>
                  )
                })}
              </div>
            </div>
          )}
          {skeinOptions && (
            <label className={styles.field}>
              <span className={styles.fieldLabel}>{t('Skein')}</span>
              <select
                className={styles.select}
                value={thread.skein || ''}
                onChange={e => { saveDraft(); onMove({ skein: e.target.value || null }) }}
              >
                <option value="">No {t('skein')}</option>
                {skeinOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
          <p className={styles.panelHint}>{t('editHint')}</p>
          <div className={styles.panelActions}>
            <button
              type="button"
              className={styles.delete}
              onClick={() => { tap([6, 30, 10]); setEditing(false); onDelete() }}
            >{t('Unravel') === 'Delete' ? 'Delete' : <>{t('Unravel')} <span className={styles.deleteSub}>(delete)</span></>}</button>
            <button type="button" className={styles.done} onClick={commitEdit}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}
