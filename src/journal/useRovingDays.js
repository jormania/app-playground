import { useEffect, useRef, useState } from 'react'
import { shiftDay } from './dates.js'

// One Tab stop for a grid of day buttons, moved with the arrow keys: the calendar's
// month (7 columns, arrows ±1 / ±7 days) and the heatmap's year (week columns, so
// Up/Down are ±1 day and Left/Right ±7). Home/End go to the first/last day shown.
// Moving past the edge calls `onLeave(-1 | 1)` (the calendar turns the month) and the
// focus follows onto the same date in the new grid.
//
// Buttons carry `data-day="YYYY-MM-DD"`; the hook focuses by that attribute.
export function useRovingDays({ keys, preferred = [], columns = 7, vertical = false, onLeave }) {
  const [active, setActive] = useState(null)
  const pendingFocus = useRef(null)
  const present = new Set(keys)
  const current = present.has(active) ? active : preferred.find(k => present.has(k)) ?? keys[0]

  useEffect(() => {
    const k = pendingFocus.current
    if (!k || !present.has(k)) return
    pendingFocus.current = null
    document.querySelector(`[data-day="${k}"]`)?.focus()
  })

  function move(to) {
    setActive(to)
    if (present.has(to)) document.querySelector(`[data-day="${to}"]`)?.focus()
    else { pendingFocus.current = to; onLeave?.(to < keys[0] ? -1 : 1) }
  }

  function onKeyDown(e) {
    const from = e.target?.dataset?.day
    if (!from) return
    const step = { ArrowLeft: vertical ? -columns : -1, ArrowRight: vertical ? columns : 1, ArrowUp: vertical ? -1 : -columns, ArrowDown: vertical ? 1 : columns }[e.key]
    if (step) { e.preventDefault(); move(shiftDay(from, step)) }
    else if (e.key === 'Home') { e.preventDefault(); move(keys[0]) }
    else if (e.key === 'End') { e.preventDefault(); move(keys[keys.length - 1]) }
  }

  return { tabIndex: (k) => (k === current ? 0 : -1), setActive, onKeyDown }
}
