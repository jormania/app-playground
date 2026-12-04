import { useEffect, useRef, useState } from 'react'

/**
 * Previous/next through a list from inside one item's detail page: a horizontal
 * swipe on the page (left = next, right = previous, as with turning a page), the
 * arrow keys, and whatever pager the app draws, all moving the same way. Each app
 * draws its own pager; this owns the order, the gesture and the motion, so
 * Wanderlist and Radar-B behave alike.
 *
 * The motion, as one continuous gesture:
 * - **Drag.** The page follows the finger 1:1 and fades a little with distance.
 *   Toward a side with nothing there it moves a quarter as far (rubber band).
 * - **Release.** It goes if it travelled past a quarter of the page (at most
 *   96 px) or was flicked (fast, and at least 24 px). Otherwise it springs back.
 * - **Going.** The current item slides out the way it was pushed and fades; the
 *   next one comes in from the side you are heading to, so it reads as moving
 *   along a row. A pager tap or an arrow key plays the same exit and entrance.
 * - Reduced motion: no slide, just the change.
 *
 * Only touch and pen start a swipe (a mouse drag on a page is text selection),
 * and a drag that starts inside `[data-no-swipe]` (a photo) is left alone. The
 * axis is decided from the first 8 px of movement and never revisited, so a
 * vertical scroll is never taken for a swipe. Same rule as `useSwipeAction`.
 */

export interface Neighbours {
  prevId: string | null
  nextId: string | null
  /** 1-based place of the current item among the ids still present, or 0. */
  position: number
  count: number
}

/**
 * The current item's neighbours in `ids`, skipping ids `has` says are gone (an
 * item deleted or synced away since the list was read). The order is the one
 * the reader came from, frozen when the item was opened: marking something
 * attended can drop it off a filtered list, and the way forward must not move
 * under the reader's thumb because of it.
 */
export function neighbours(ids: readonly string[], currentId: string, has: (id: string) => boolean = () => true): Neighbours {
  const live = ids.filter((id) => id === currentId || has(id))
  const i = live.indexOf(currentId)
  if (i < 0) return { prevId: null, nextId: null, position: 0, count: live.length }
  return {
    prevId: i > 0 ? live[i - 1] : null,
    nextId: i < live.length - 1 ? live[i + 1] : null,
    position: i + 1,
    count: live.length,
  }
}

export interface SwipePagerOptions {
  onPrev?: (() => void) | null
  onNext?: (() => void) | null
  /** Off while something sits on top of the page (a sheet, a lightbox). */
  disabled?: boolean
}

export interface SwipePager {
  /** Attach to the element that moves (it must not hold the fixed pager). */
  ref: React.RefObject<HTMLElement | null>
  /** Live drag offset in px; 0 at rest. */
  dx: number
  /** Inline style for the moving element while dragging. */
  style: React.CSSProperties | undefined
  bind: {
    onPointerDown: (e: React.PointerEvent) => void
    onPointerMove: (e: React.PointerEvent) => void
    onPointerUp: (e: React.PointerEvent) => void
    onPointerCancel: () => void
  }
  /** Move with the same motion as a swipe; for the pager's buttons. */
  go: (dir: 'prev' | 'next') => void
}

const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
const OUT_MS = 170
const IN_MS = 240
const EASE_OUT = 'cubic-bezier(0.4, 0, 1, 1)' // leaving: accelerate away
const EASE_IN = 'cubic-bezier(0.2, 0.8, 0.2, 1)' // arriving: settle

function reducedMotion(): boolean {
  try { return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false } catch { return false }
}
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

export function useSwipePager({ onPrev, onNext, disabled = false }: SwipePagerOptions): SwipePager {
  const ref = useRef<HTMLElement | null>(null)
  const [dx, setDx] = useState(0)
  const busy = useRef(false)
  const gesture = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; id: number; lastX: number; lastT: number; v: number } | null>(null)

  // Callbacks read through a ref: the key listener is attached once, and an
  // animation that outlives a render still calls the current handler.
  const latest = useRef({ onPrev, onNext, disabled })
  latest.current = { onPrev, onNext, disabled }

  async function go(dir: 'prev' | 'next', fromDx = 0) {
    const fn = dir === 'next' ? latest.current.onNext : latest.current.onPrev
    if (!fn || busy.current) return
    const el = ref.current
    if (!el || typeof el.animate !== 'function' || reducedMotion()) {
      setDx(0)
      fn()
      return
    }
    busy.current = true
    try {
      const w = el.offsetWidth || window.innerWidth
      const sign = dir === 'next' ? -1 : 1
      // Always onward from where the finger left it, never back.
      const outTo = sign * Math.max(w * 0.45, Math.abs(fromDx) + w * 0.2)
      const left = Math.max(0.3, 1 - Math.abs(fromDx) / Math.abs(outTo))
      const out = el.animate(
        [
          { transform: `translateX(${fromDx}px)`, opacity: String(dragOpacity(fromDx, w)) },
          { transform: `translateX(${outTo}px)`, opacity: '0' },
        ],
        { duration: OUT_MS * left, easing: EASE_OUT, fill: 'forwards' },
      )
      await out.finished.catch(() => {})
      setDx(0)
      fn()
      await nextFrame() // the next item is rendered (and scrolled to the top)
      const arrive = el.animate(
        [
          { transform: `translateX(${-sign * w * 0.3}px)`, opacity: '0' },
          { transform: 'none', opacity: '1' },
        ],
        { duration: IN_MS, easing: EASE_IN },
      )
      out.cancel()
      await arrive.finished.catch(() => {})
    } finally {
      busy.current = false
    }
  }

  function springBack(from: number) {
    setDx(0)
    const el = ref.current
    if (!from || !el || typeof el.animate !== 'function' || reducedMotion()) return
    const w = el.offsetWidth || window.innerWidth
    el.animate(
      [{ transform: `translateX(${from}px)`, opacity: String(dragOpacity(from, w)) }, { transform: 'none', opacity: '1' }],
      { duration: 220, easing: EASE_IN },
    )
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (latest.current.disabled || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if ((e.target as Element | null)?.closest?.(TYPING)) return
      if (e.key === 'ArrowLeft' && latest.current.onPrev) { e.preventDefault(); void go('prev') }
      else if (e.key === 'ArrowRight' && latest.current.onNext) { e.preventDefault(); void go('next') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads everything through refs
  }, [])

  const off = disabled || (!onPrev && !onNext)

  function onPointerDown(e: React.PointerEvent) {
    if (off || busy.current) return
    if (e.pointerType === 'mouse') return
    if ((e.target as Element | null)?.closest?.('[data-no-swipe]')) return
    gesture.current = { x: e.clientX, y: e.clientY, axis: null, id: e.pointerId, lastX: e.clientX, lastT: performance.now(), v: 0 }
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const mx = e.clientX - g.x
    const my = e.clientY - g.y
    if (!g.axis) {
      if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
        g.axis = 'x'
        try { (e.currentTarget as Element).setPointerCapture(e.pointerId) } catch { /* ignore */ }
      } else if (Math.abs(my) > 8) {
        gesture.current = null // vertical: the page's own scroll
        return
      } else return
    }
    const t = performance.now()
    const dt = t - g.lastT
    if (dt > 0) g.v = 0.7 * ((e.clientX - g.lastX) / dt) + 0.3 * g.v
    g.lastX = e.clientX
    g.lastT = t
    const target = mx < 0 ? latest.current.onNext : latest.current.onPrev
    setDx(target ? mx : mx / 4)
  }

  function onPointerUp(e: React.PointerEvent) {
    const g = gesture.current
    gesture.current = null
    if (!g || g.axis !== 'x') return
    const mx = e.clientX - g.x
    const dir = mx < 0 ? 'next' : 'prev'
    const has = dir === 'next' ? latest.current.onNext : latest.current.onPrev
    const w = ref.current?.offsetWidth || window.innerWidth
    const far = Math.abs(mx) > Math.min(96, w * 0.25)
    const flick = Math.abs(mx) > 24 && Math.abs(g.v) > 0.45 && Math.sign(g.v) === Math.sign(mx)
    if (has && (far || flick)) void go(dir, mx)
    else springBack(has ? mx : mx / 4)
  }

  function onPointerCancel() {
    const g = gesture.current
    gesture.current = null
    if (g?.axis === 'x') springBack(dx)
  }

  const style: React.CSSProperties | undefined = dx
    ? { transform: `translateX(${dx}px)`, opacity: dragOpacity(dx, Math.min(window.innerWidth, 720)) }
    : undefined

  return { ref, dx, style, bind: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }, go: (d) => { void go(d) } }
}

function dragOpacity(dx: number, w: number): number {
  return Math.max(0.55, 1 - (Math.abs(dx) / w) * 0.6)
}
