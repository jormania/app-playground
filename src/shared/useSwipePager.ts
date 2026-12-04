import { useEffect, useRef } from 'react'
import { useSwipeAction } from './useSwipeAction'

/**
 * Previous/next through a list from inside one item's detail page: a horizontal
 * swipe on the page (left = next, right = previous, as with turning a page) and
 * the arrow keys. Each app draws its own pager footer; this owns only the order
 * and the gesture, so Wanderlist and Radar-B behave alike.
 *
 * Built on `useSwipeAction` (same axis lock, threshold and elastic feel), with
 * three differences a whole page needs and a list row doesn't:
 * - **Touch and pen only.** A mouse drag on a page is someone selecting text.
 * - **Opt-out zones.** A drag that starts inside `[data-no-swipe]` (a photo, a
 *   horizontally scrolling strip) is left alone.
 * - **No target, little travel.** Where there is no previous or next, the page
 *   moves a quarter as far and nothing fires, so the edge is felt, not guessed.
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
  /** Offset for `translateX` while dragging; 0 at rest. */
  dx: number
  bind: ReturnType<typeof useSwipeAction>['bind']
}

const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

export function useSwipePager({ onPrev, onNext, disabled = false }: SwipePagerOptions): SwipePager {
  const { dx, bind } = useSwipeAction({
    threshold: 64,
    onSwipeLeft: onNext ?? undefined,
    onSwipeRight: onPrev ?? undefined,
    disabled: disabled || (!onPrev && !onNext),
  })

  // Arrow keys, read through a ref so the listener is attached once.
  const keys = useRef({ onPrev, onNext, disabled })
  keys.current = { onPrev, onNext, disabled }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const k = keys.current
      if (k.disabled || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const target = e.target as Element | null
      if (target?.closest?.(TYPING)) return
      if (e.key === 'ArrowLeft' && k.onPrev) { e.preventDefault(); k.onPrev() }
      else if (e.key === 'ArrowRight' && k.onNext) { e.preventDefault(); k.onNext() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pagerBind = {
    ...bind,
    onPointerDown(e: React.PointerEvent) {
      if (e.pointerType === 'mouse') return
      if ((e.target as Element | null)?.closest?.('[data-no-swipe]')) return
      bind.onPointerDown(e)
    },
  }

  const hasTarget = dx < 0 ? Boolean(onNext) : dx > 0 ? Boolean(onPrev) : true
  return { dx: hasTarget ? dx : dx / 4, bind: pagerBind }
}
