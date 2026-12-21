import { useCallback, useEffect, useMemo, useRef } from 'react'
import ThreadRow from './ThreadRow.jsx'
import { useDrag } from '../lib/dragContext.jsx'
import { tap } from '../lib/haptics.js'
import { rhythmHeatRankFor, heatRanks } from '../lib/model.js'
import styles from './ThreadList.module.css'

// An ordered stack of threads with drag-to-reorder AND cross-column drag. The
// drag lifecycle is owned by the shared DragProvider (see lib/dragContext.jsx),
// so a thread can be flung within this group or onto another day / skein. Each
// list registers itself as a drop container; a gold insertion line marks where
// the dragged thread will land and the source row dims in place — robust on touch
// and mouse alike, no layout maths chasing the finger.
//
// `rhythmHeatRanks`, when passed (only for a rhythm block), is a Map from
// `rhythmTemplateHeatRanks` — each thread's heat colour is looked up by its
// (skein, title), FIXED to match its rank in the Skeins view, the same on every
// day it's cast to. This only changes the colour ThreadRow paints, never the
// array position used for reordering (nudge / drag caret keep using the plain
// index).
// `heatGroup` is the WHOLE group the list belongs to (unfiltered, woven
// included); heat is each thread's place among that group's open threads, so
// search and the woven toggles never recolour anything. Defaults to `tasks`.
export default function ThreadList({ tasks, heatGroup, containerId, meta, onReorder, onToggle, onDelete, onEdit, renderAssign, rhythmHeatRanks, dayOptions, dayCaption, onMove, skeinOptions }) {
  const drag = useDrag()
  const ranks = useMemo(() => heatRanks(heatGroup || tasks), [heatGroup, tasks])
  const rowRefs = useRef(new Map())
  const listRef = useRef(null)

  const setRowRef = useCallback((id, el) => {
    if (el) rowRefs.current.set(id, el)
    else rowRefs.current.delete(id)
  }, [])

  // Where, in this group's order, would the pointer drop a thread (excluding the
  // dragged one if it lives here)?
  const indexAt = useCallback((clientY, draggingId) => {
    const others = tasks.filter(t => t.id !== draggingId)
    for (let i = 0; i < others.length; i++) {
      const el = rowRefs.current.get(others[i].id)
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (clientY < r.top + r.height / 2) return i
    }
    return others.length
  }, [tasks])

  // Register this list as a drop container for the shared drag controller.
  useEffect(() => {
    if (!drag) return undefined
    return drag.register(containerId, { el: listRef.current, meta, indexAt })
  }, [drag, containerId, meta, indexAt])

  const active = drag && drag.active
  const over = drag && drag.over
  const isTarget = over && over.id === containerId
  const draggingId = active && active.thread.id

  function startDrag(e, thread) {
    e.preventDefault()
    if (drag) { drag.begin(thread, containerId); tap(6) }
  }

  // Keyboard reorder: move a thread one slot up/down within the group.
  function nudge(thread, currentIndex, delta) {
    const target = currentIndex + delta
    if (target < 0 || target > tasks.length - 1) return
    onReorder(thread.id, target)
  }

  return (
    <ul className={`${styles.list} ${isTarget ? styles.target : ''}`} ref={listRef}>
      {tasks.map((thread, i) => (
        <li key={thread.id} ref={el => setRowRef(thread.id, el)} className={styles.slot}>
          {isTarget && over.index === i && draggingId !== thread.id && <div className={styles.caret} aria-hidden="true" />}
          <ThreadRow
            thread={thread}
            index={rhythmHeatRanks ? rhythmHeatRankFor(rhythmHeatRanks, thread) : (ranks.get(thread.id) ?? null)}
            rankCount={rhythmHeatRanks ? undefined : ranks.size}
            dragging={draggingId === thread.id}
            onToggle={done => onToggle(thread.id, done)}
            onDelete={() => onDelete(thread.id)}
            onEdit={title => onEdit(thread.id, title)}
            onNudge={delta => nudge(thread, i, delta)}
            onDragStart={e => startDrag(e, thread)}
            assign={renderAssign ? renderAssign(thread) : null}
            dayOptions={typeof dayOptions === 'function' ? dayOptions(thread) : dayOptions}
            dayCaption={dayCaption}
            skeinOptions={skeinOptions}
            onMove={patch => onMove?.(thread.id, patch)}
          />
        </li>
      ))}
      {isTarget && over.index === tasks.length && <li className={`${styles.slot} ${styles.caret}`} aria-hidden="true" />}
      {isTarget && tasks.length === 0 && <li className={`${styles.slot} ${styles.emptyDrop}`} aria-hidden="true" />}
    </ul>
  )
}
