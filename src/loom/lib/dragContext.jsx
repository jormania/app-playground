import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { tap } from './haptics.js'

// Cross-container drag. One drag can travel from any registered list (a day
// column, the distaff, a skein) onto any other — the tactile upgrade over the
// day-mover chip. The lifecycle lives here, centrally, so there's exactly one set
// of global pointer listeners no matter how many columns are on screen.
//
// Each ThreadList registers itself with an id, its DOM node, some `meta` (what
// kind of container it is — a day, the backlog, a skein) and an `indexAt(clientY,
// draggingId)` that reports where a drop would land within it. On drop, the view
// that owns the provider resolves the move via `onDrop({ thread, fromMeta,
// toMeta, toIndex })` — reordering within, or reassigning day/skein, in one write.

//
// Accidental drags (2026-12-21). On a phone the grips run down the right edge,
// where a thumb lands to scroll, and a drag used to lift on first touch. Now:
//   • touch and pen lift only after a still hold of HOLD_MS; moving more than
//     HOLD_SLOP px first means "scroll", and nothing lifts (the grip allows
//     panning, so the page simply scrolls);
//   • once lifted, the page stops scrolling under the finger (touchmove is
//     cancelled) and a short buzz says the thread is in hand;
//   • a drop counts only after the pointer has travelled DROP_MIN px, so
//     letting go of a lifted thread where it was changes nothing.
// A mouse lifts at once, as before: it has no scroll to confuse with a drag.
export const HOLD_MS = 280
export const HOLD_SLOP = 8
export const DROP_MIN = 10

const DragCtx = createContext(null)

export function DragProvider({ children, onDrop }) {
  const containers = useRef(new Map())
  const [active, setActive] = useState(null) // { thread, fromId }
  const [over, setOver] = useState(null)      // { id, index }
  const activeRef = useRef(null)
  const overRef = useRef(null)
  activeRef.current = active
  overRef.current = over

  const register = useCallback((id, api) => {
    containers.current.set(id, api)
    return () => { containers.current.delete(id) }
  }, [])

  const startRef = useRef(null) // where the lifted pointer was
  const pending = useRef(null)  // a touch hold not yet long enough

  const lift = useCallback((thread, fromId, x, y) => {
    startRef.current = { x, y, travelled: false }
    setActive({ thread, fromId })
    setOver({ id: fromId, index: null })
  }, [])

  const cancelPending = useCallback(() => {
    const p = pending.current
    if (!p) return
    clearTimeout(p.timer)
    window.removeEventListener('pointermove', p.onMove)
    window.removeEventListener('pointerup', cancelPending)
    window.removeEventListener('pointercancel', cancelPending)
    pending.current = null
  }, [])

  // `e` is the grip's pointerdown. Older callers pass none: lift at once.
  const begin = useCallback((thread, fromId, e) => {
    cancelPending()
    const x = e?.clientX ?? 0
    const y = e?.clientY ?? 0
    if (!e || e.pointerType === 'mouse') { lift(thread, fromId, x, y); return }
    const onMove = ev => {
      if (ev.pointerId !== e.pointerId) return
      if (Math.hypot(ev.clientX - x, ev.clientY - y) > HOLD_SLOP) cancelPending()
    }
    const timer = setTimeout(() => {
      cancelPending()
      lift(thread, fromId, x, y)
      tap(12)
    }, HOLD_MS)
    pending.current = { timer, onMove }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', cancelPending)
    window.addEventListener('pointercancel', cancelPending)
  }, [cancelPending, lift])

  useEffect(() => cancelPending, [cancelPending])

  useEffect(() => {
    if (!active) return
    function move(e) {
      const s = startRef.current
      if (s && !s.travelled && Math.hypot(e.clientX - s.x, e.clientY - s.y) >= DROP_MIN) s.travelled = true
      let found = null
      for (const [id, api] of containers.current) {
        const r = api.el && api.el.getBoundingClientRect()
        if (!r) continue
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          found = { id, index: api.indexAt(e.clientY, active.thread.id) }
          break
        }
      }
      if (found) setOver(found)
    }
    function up() {
      const a = activeRef.current
      const o = overRef.current
      // Only a drop with a resolved landing index counts — a bare press-and-release
      // on the grip (no pointer movement, index still null) must be a no-op, never a
      // silent reorder to the end of the column.
      if (a && o && o.index != null && startRef.current?.travelled) {
        const from = containers.current.get(a.fromId)
        const to = containers.current.get(o.id)
        if (to && onDrop) {
          onDrop({ thread: a.thread, fromId: a.fromId, toId: o.id, toIndex: o.index, fromMeta: from && from.meta, toMeta: to.meta })
        }
      }
      startRef.current = null
      setActive(null)
      setOver(null)
    }
    // A lifted thread owns the finger: the page must not scroll under it.
    function noScroll(e) { if (e.cancelable) e.preventDefault() }
    window.addEventListener('touchmove', noScroll, { passive: false })
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('touchmove', noScroll)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [active, onDrop])

  return (
    <DragCtx.Provider value={{ register, begin, active, over }}>
      {children}
    </DragCtx.Provider>
  )
}

export function useDrag() {
  return useContext(DragCtx)
}
