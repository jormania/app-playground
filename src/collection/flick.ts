import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { still } from '../shared/useWidth'

/** Further than this and it begins nearer: nobody wants to watch eighty of them go by. */
const FAR = 12

/**
 * A row of things to flick through, one of them in front: Liner Notes' crate, Marginalia's shelf. This holds where you are and
 * the hand on it: a drag with its momentum, a wheel turned sideways, and how it comes to rest. The app draws the things and
 * says in `place` where each stands for a position, which may lie between two of them while it moves.
 */
export function useFlick({ ids, first, each, place, roll }: {
  ids: readonly string[]
  /** The one in front as it opens. */
  first: number
  /** How far a hand moves for one of them, in pixels. */
  each: number
  place: (pos: number) => void
  /** It comes to rest as you arrive. */
  roll?: boolean
}) {
  const last = ids.length - 1
  const hold = useCallback((i: number) => Math.max(0, Math.min(last, i)), [last])
  const [at, setAt] = useState(() => hold(first))
  const [settled, setSettled] = useState(true)
  const pos = useRef(at)
  const target = useRef(at)
  const frame = useRef(0)
  // As the page opens it rolls in, and the one it comes to is in front all along: its name must not run through five others.
  const arriving = useRef(false)
  const put = useCallback(() => place(pos.current), [place])

  const run = useCallback(() => {
    if (frame.current) return
    setSettled(false)
    let t0 = performance.now()
    const step = (t: number) => {
      // A frame is stamped when it began, which can be before the press that asked for it.
      const gone = Math.max(0, Math.min(50, t - t0))
      t0 = t
      const left = target.current - pos.current
      if (Math.abs(left) > FAR) pos.current = target.current - Math.sign(left) * FAR
      pos.current += (target.current - pos.current) * (1 - Math.exp(-gone / 95))
      const done = Math.abs(target.current - pos.current) < 0.004
      if (done) pos.current = target.current
      if (!arriving.current || done) setAt(Math.round(pos.current))
      put()
      if (done) { arriving.current = false; frame.current = 0; setSettled(true) } else frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }, [put])
  const to = useCallback((i: number) => {
    arriving.current = false
    target.current = hold(i)
    if (still() || typeof requestAnimationFrame === 'undefined') { pos.current = target.current; setAt(target.current); setSettled(true); put() } else run()
  }, [hold, put, run])
  useLayoutEffect(put)
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0 }, [])
  // One came or went: the same one stays in front.
  // The list is also made anew whenever anything is saved, and then a hand on its way must not be pulled back.
  const front = useRef({ id: ids[at], i: at })
  useLayoutEffect(() => {
    const i = ids.indexOf(front.current.id)
    const moved = i >= 0 ? i - front.current.i : 0
    const next = hold(Math.round(target.current) + moved)
    if (!moved && next === Math.round(target.current)) return
    pos.current = Math.max(0, Math.min(last, pos.current + moved)); target.current = next
    front.current = { id: ids[hold(Math.round(pos.current))], i: hold(Math.round(pos.current)) }
    setAt(front.current.i)
    if (next !== pos.current) run()
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  const now = ids[Math.min(at, last)]
  useLayoutEffect(() => { front.current = { id: now, i: Math.min(at, last) } }, [now, at, last])
  useEffect(() => { if (roll && !still() && last > 6) { arriving.current = true; pos.current = hold(at + (at > last / 2 ? -5 : 5)); run() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* a finger or a mouse on it */
  const drag = useRef<{ x: number; from: number; on: boolean; at: number; t: number; v: number } | null>(null)
  const dragged = useRef(false)
  const down = (e: React.PointerEvent) => { if (e.button) return; drag.current = { x: e.clientX, from: pos.current, on: false, at: e.clientX, t: e.timeStamp, v: 0 }; dragged.current = false }
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 7) return
      d.on = true; dragged.current = true; arriving.current = false
      e.currentTarget.setPointerCapture?.(e.pointerId)
      cancelAnimationFrame(frame.current); frame.current = 0
      d.x = e.clientX; d.from = pos.current
      setSettled(false)
    }
    const dt = Math.max(1, e.timeStamp - d.t)
    d.v = 0.7 * ((d.at - e.clientX) / dt) + 0.3 * d.v
    d.at = e.clientX; d.t = e.timeStamp
    pos.current = Math.max(-0.4, Math.min(last + 0.4, d.from + (d.x - e.clientX) / each))
    target.current = pos.current
    setAt(hold(Math.round(pos.current)))
    put()
  }
  const up = () => { const d = drag.current; drag.current = null; if (d?.on) to(Math.round(pos.current + (d.v * 170) / each)) }
  const wheel = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  // Sideways only, and not passive: the page must not go back in history because of a flick.
  useEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const on = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      wheel.current += e.deltaX
      const n = Math.trunc(wheel.current / 40)
      if (n) { wheel.current -= n * 40; to(Math.round(target.current) + n) }
    }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [to])

  return {
    at: Math.max(0, Math.min(at, last)), settled, to, stage, hand: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up },
    /** Whether the press that just ended was a drag. */
    wasDragged: () => dragged.current,
  }
}
