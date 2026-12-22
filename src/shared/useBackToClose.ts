import { useEffect, useRef } from 'react'

/**
 * Lets the browser's Back (Android's back gesture, iOS's edge swipe, a mouse's back
 * button) close an in-page layer — a detail view, a sheet, an editor — instead of
 * leaving the app.
 *
 * While `open` is true the layer owns one history entry, pushed on open. Back pops it
 * and calls `onClose`. Closing the layer any other way (its own ✕, Escape, a save)
 * consumes that entry again, so the history never fills with dead steps.
 *
 * Layers stack: each records its depth in `history.state`, and a popstate closes only
 * the layers above the depth the browser landed on. A detail with a sheet on top
 * therefore closes the sheet first, then the detail.
 *
 * `onClose` may return `false` to refuse (an editor with unsaved changes whose
 * "discard?" was declined): the entry is pushed back and the layer stays.
 *
 * Several layers closing in one React commit (a save that closes both the sheet and
 * the detail) are folded into one `history.go(-n)`; two back-to-back traversals
 * aren't reliably honoured by every browser.
 */

const KEY = '__layerDepth'

type State = Record<string, unknown> | null

function depthOf(state: unknown): number {
  const d = (state as State)?.[KEY]
  return typeof d === 'number' ? d : 0
}

/** The depth the app believes is on top, kept in step synchronously — history's own
 *  state lags behind a pending traversal. */
let logicalDepth = 0
let pendingBack = 0
let scheduled = false
let initialised = false

function dropMarker() {
  if (depthOf(window.history.state) === 0) return
  const { [KEY]: _drop, ...rest } = (window.history.state ?? {}) as Record<string, unknown>
  void _drop
  window.history.replaceState(Object.keys(rest).length ? rest : null, '')
}

function init() {
  if (initialised) return
  initialised = true
  // A reload keeps history.state: a layer that was open before it is closed now, so
  // its marker must not be read as one that still is.
  dropMarker()
  logicalDepth = 0
  // These entries are the page's own layers, not pages: the browser restoring a stored
  // scroll offset when one is popped would fight the app's own restore (Wanderlist puts
  // the list back where it was) and win, animating the list back to the top.
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
}

function scheduleBack(n: number) {
  pendingBack += n
  if (scheduled) return
  scheduled = true
  queueMicrotask(() => {
    scheduled = false
    const steps = pendingBack
    pendingBack = 0
    // Only when the layer's own entry is still on top. A dialog that closes and then goes to
    // another screen ("Clear", then home) has a page above it now, and a step back would undo
    // that navigation; its entry is left behind instead.
    if (steps > 0 && depthOf(window.history.state) > 0) window.history.go(-steps)
  })
}

export function useBackToClose(open: boolean, onClose: () => boolean | void): void {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open || typeof window === 'undefined') return
    init()
    const depth = logicalDepth + 1
    const push = () => {
      // A layer that closed earlier in this same commit left its entry waiting to be
      // removed — and that entry sits at exactly this depth. Keep it instead of pushing
      // a new one, or the pending go(-n) would pop the layer that just opened.
      if (pendingBack > 0) {
        pendingBack--
        logicalDepth = depth
        return
      }
      // Back onto the entry of a layer that closed by going to another screen: nothing is open
      // here any more, so its marker must not be read as one that is.
      if (depth === 1) dropMarker()
      window.history.pushState({ ...((window.history.state ?? {}) as object), [KEY]: depth }, '')
      logicalDepth = depth
    }
    push()
    let popped = false

    function onPop(e: PopStateEvent) {
      const landed = depthOf(e.state)
      if (landed >= depth) return // still at or above this layer
      if (popped) return
      logicalDepth = Math.min(logicalDepth, landed)
      if (onCloseRef.current() === false) {
        push() // refused — put the entry back, stay open
        return
      }
      popped = true
    }

    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (popped) return
      // Closed in-page: take this layer's entry (and any above it) off the history.
      if (logicalDepth >= depth) {
        const n = logicalDepth - depth + 1
        logicalDepth = depth - 1
        scheduleBack(n)
      }
    }
  }, [open])
}

/** Test seam: forget module state between tests. */
export function __resetBackToClose() {
  logicalDepth = 0
  pendingBack = 0
  scheduled = false
  initialised = false
}
