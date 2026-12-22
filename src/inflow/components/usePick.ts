import { useState, type PointerEvent } from 'react'

/**
 * Looking at one part of a chart: a mouse previews what it is over; a tap or a click keeps it
 * until the same part is chosen again. Touch is left out of the preview: a phone sends an "enter"
 * just before every tap, which undid the tap on a donut and kept a bar lit after it was let go.
 */
export function usePick<T>() {
  const [hovered, setHovered] = useState<T | null>(null)
  const [picked, setPicked] = useState<T | null>(null)
  return {
    at: hovered ?? picked,
    clear: () => { setPicked(null); setHovered(null) },
    hover: (v: T) => ({
      onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') setHovered(v) },
      onPointerLeave: () => setHovered(null),
    }),
    toggle: (v: T) => { setHovered(null); setPicked((p) => (p === v ? null : v)) },
  }
}
