import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Album } from '../domain'
import { light, lightOf, useLights } from '../app/lights'
import { keepFor, recall } from '../app/nav'
import { openTroubles } from '../lib/checks'
import { byArtist } from '../lib/find'
import { formatOf, meanKbps } from '../lib/quality'
import { list, plural } from '../lib/words'
import { level } from './Groove'
import { Slipped } from './Record'
import { Sleeve } from './Sleeve'
import { still, useWidth } from './useWidth'
import styles from '../styles/stage.module.css'

const EACH_SIDE = 6
/** Further than this and the crate begins nearer: nobody wants to watch eighty sleeves go by. */
const FAR = 12

/** Where a sleeve stands, by how far it is from the front. */
export function stand(d: number, size: number): { transform: string; opacity: number; zIndex: number } {
  const a = Math.abs(d)
  const near = Math.min(a, 1)
  const s = Math.sign(d)
  const x = s * (near * size * 0.98 + Math.max(0, a - 1) * size * 0.3)
  const z = -near * size * 0.42 - Math.max(0, a - 1) * size * 0.07
  return { transform: `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${(-s * near * 56).toFixed(2)}deg)`, opacity: Math.max(0, Math.min(1, EACH_SIDE + 0.4 - a)), zIndex: 100 - Math.round(a * 10) }
}

/**
 * The whole player as a crate to flick through. Drag it, press a sleeve, or pull the fader under it: a bar an album,
 * by artist, as tall as the copy is good and in its cover's own colour. The one in front lights the room.
 */
export function Crate({ albums, twice, today, open }: { albums: Album[]; twice: Set<string>; today: string; open: (id: string) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const sorted = useMemo(() => [...albums].sort(byArtist), [albums])
  const last = sorted.length - 1
  const hold = useCallback((i: number) => Math.max(0, Math.min(last, i)), [last])
  // The one you left it at; on a new visit another each day, so that the crate isn't always open at the letter A.
  const [first] = useState(() => { const i = sorted.findIndex((a) => a.id === recall('front')); return i >= 0 ? i : [...today].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % Math.max(1, sorted.length) })
  const [at, setAt] = useState(first)
  const [settled, setSettled] = useState(true)
  const pos = useRef(first)
  const target = useRef(first)
  const frame = useRef(0)
  const cards = useRef(new Map<number, HTMLElement>())
  // A phone on its side is low: the sleeve, its name and the menu should all be in view. Asked with the width, not as the address bar comes and goes.
  const size = useMemo(() => Math.round(Math.max(150, Math.min(width * 0.54, 340, window.innerHeight < 520 ? window.innerHeight * 0.42 : 340), Math.min(172, window.innerHeight * 0.42))), [width])

  const place = useCallback(() => { for (const [i, el] of cards.current) Object.assign(el.style, stand(i - pos.current, size), { zIndex: String(stand(i - pos.current, size).zIndex) }) }, [size])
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
      setAt(Math.round(pos.current))
      place()
      if (done) { frame.current = 0; setSettled(true) } else frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }, [place])
  const to = useCallback((i: number) => {
    target.current = hold(i)
    if (still() || typeof requestAnimationFrame === 'undefined') { pos.current = target.current; setAt(target.current); setSettled(true); place() } else run()
  }, [hold, place, run])
  useLayoutEffect(place)
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0 }, [])
  // An album came or went: the same one stays in front.
  const front = useRef(sorted[first]?.id)
  useLayoutEffect(() => {
    const i = sorted.findIndex((a) => a.id === front.current)
    const next = i >= 0 ? i : hold(Math.round(pos.current))
    if (next !== Math.round(target.current)) { pos.current = next; target.current = next; setAt(next) }
  }, [sorted]) // eslint-disable-line react-hooks/exhaustive-deps
  // It comes to rest as you arrive, the first time.
  useEffect(() => { if (!recall('front') && !still() && last > 6) { pos.current = hold(first + (first > last / 2 ? -5 : 5)); run() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const now = sorted[Math.min(at, last)]
  const lights = useLights()
  useEffect(() => {
    if (!now) return undefined
    front.current = now.id
    // Not every sleeve that flies past.
    const t = setTimeout(() => { light(lightOf(now)); keepFor('front', now.id) }, 130)
    return () => clearTimeout(t)
  }, [now, lights])

  /* a finger or a mouse on the crate */
  const drag = useRef<{ x: number; y: number; from: number; on: boolean; at: number; t: number; v: number } | null>(null)
  const dragged = useRef(false)
  const down = (e: React.PointerEvent) => { if (e.button) return; drag.current = { x: e.clientX, y: e.clientY, from: pos.current, on: false, at: e.clientX, t: e.timeStamp, v: 0 }; dragged.current = false }
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d) return
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 7) return
      d.on = true; dragged.current = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
      cancelAnimationFrame(frame.current); frame.current = 0
      d.x = e.clientX; d.from = pos.current
      setSettled(false)
    }
    const dt = Math.max(1, e.timeStamp - d.t)
    d.v = 0.7 * ((d.at - e.clientX) / dt) + 0.3 * d.v
    d.at = e.clientX; d.t = e.timeStamp
    pos.current = Math.max(-0.4, Math.min(last + 0.4, d.from + (d.x - e.clientX) / (size * 0.42)))
    target.current = pos.current
    setAt(hold(Math.round(pos.current)))
    place()
  }
  const up = () => { const d = drag.current; drag.current = null; if (d?.on) to(Math.round(pos.current + (d.v * 170) / (size * 0.42))) }
  const wheel = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  // Sideways only, and not passive: the page must not go back in history because a crate was flicked.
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

  const troubles = useMemo(() => new Map(sorted.map((a) => [a.id, openTroubles(a, twice)])), [sorted, twice])
  if (!now) return null
  const wrong = troubles.get(now.id)!
  const shown = sorted.slice(Math.max(0, at - EACH_SIDE), at + EACH_SIDE + 1)
  return (
    <div className={styles.crate} style={{ '--size': `${size}px` } as React.CSSProperties}>
      <div ref={box} className={styles.stage}>
        <div ref={stage} className={styles.floor} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {shown.map((a) => {
            const i = sorted.indexOf(a)
            return (
              <div key={a.id} ref={(el) => { if (el) cards.current.set(i, el); else cards.current.delete(i) }} className={styles.card} data-front={(i === at && settled) || undefined}
                onClick={() => { if (dragged.current) return; if (i === at) open(a.id); else to(i) }}>
                {i === at && <Slipped><Sleeve album={a} /></Slipped>}
                <Sleeve album={a} />
              </div>
            )
          })}
        </div>
      </div>
      <button type="button" className={styles.caption} onClick={() => open(now.id)}>
        <b>{now.title}</b>
        <span>{[now.artist, now.year].filter(Boolean).join(', ')}</span>
        <span>{formatOf(now.tracks)}{'\u00a0'}<ArrowRight size={16} aria-hidden /></span>
        {wrong.length > 0 && <em>{list(wrong.map((c) => c.detail))}</em>}
      </button>
      <Fader albums={sorted} troubles={troubles} at={at} to={to} open={() => open(now.id)} />
    </div>
  )
}

const TALL = 74
const FOOT = 34
/** On its own, so that a flick redraws the few bars that move and not every album there is. */
const Bar = memo(function Bar({ x, w, h, fill, on, wrong }: { x: number; w: number; h: number; fill: string; on: boolean; wrong: boolean }) {
  return (
    <g>
      <rect x={x - w / 2} y={TALL - h} width={w} height={h} rx={Math.min(3, w / 2)} fill={fill} opacity={on ? 1 : 0.72} />
      {wrong && <circle cx={x} cy={TALL + 8} r={Math.max(2, Math.min(3.2, w / 2))} fill="var(--sticker)" />}
    </g>
  )
})
function Fader({ albums, troubles, at, to, open }: { albums: Album[]; troubles: Map<string, ReturnType<typeof openTroubles>>; at: number; to: (i: number) => void; open: () => void }) {
  const [box, width] = useWidth<HTMLDivElement>(340)
  useLights()
  const bars = useMemo(() => {
    const gap = (i: number) => (i === 0 ? 0 : albums[i].category !== albums[i - 1].category ? 2 : albums[i].artist !== albums[i - 1].artist ? 0.7 : 0)
    const total = albums.reduce((s, _, i) => s + 1 + gap(i), 0) || 1
    const step = Math.min(width / total, 26)
    let x = (width - step * total) / 2
    return albums.map((a, i) => { x += gap(i) * step; const b = { a, x: x + step / 2, w: Math.max(1, step * 0.66), h: level(meanKbps(a.tracks)) }; x += step; return b })
  }, [albums, width])
  const nearest = (clientX: number) => { const x = clientX - box.current!.getBoundingClientRect().left; return bars.reduce((best, b, i) => (Math.abs(b.x - x) < Math.abs(bars[best].x - x) ? i : best), 0) }
  const now = bars[Math.min(at, bars.length - 1)]
  // A finger that only scrolls the page passes over it: it is pulled once it goes sideways, or pressed.
  const touch = useRef<number | null>(null)
  const wrong = troubles.get(now.a.id)!
  return (
    <div
      ref={box} className={styles.fader} role="slider" tabIndex={0} aria-label="Every album on the player" aria-valuemin={1} aria-valuemax={bars.length} aria-valuenow={at + 1}
      aria-valuetext={`${[now.a.artist, now.a.title].filter(Boolean).join(', ')}. ${formatOf(now.a.tracks)}, ${plural(now.a.tracks.length, 'track')}${wrong.length ? `. ${wrong.map((c) => c.detail).join('. ')}` : ''}`}
      style={{ height: TALL + FOOT }}
      onPointerDown={(e) => {
        if (e.button) return
        if (e.pointerType === 'touch') { touch.current = e.clientX; return }
        e.currentTarget.setPointerCapture?.(e.pointerId)
        to(nearest(e.clientX))
      }}
      onPointerMove={(e) => {
        if (touch.current !== null) { if (Math.abs(e.clientX - touch.current) < 6) return; touch.current = null; e.currentTarget.setPointerCapture?.(e.pointerId) }
        if (e.buttons) to(nearest(e.clientX))
      }}
      onPointerUp={(e) => { if (touch.current !== null) { touch.current = null; to(nearest(e.clientX)) } }}
      onPointerCancel={() => { touch.current = null }}
      onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]
        if (step) { e.preventDefault(); to(at + step) }
        if (e.key === 'Home') { e.preventDefault(); to(0) }
        if (e.key === 'End') { e.preventDefault(); to(bars.length - 1) }
        if (e.key === 'Enter') open()
      }}
    >
      <svg width={width} height={TALL + FOOT} aria-hidden="true">
        {bars.map((b, i) => {
          // The bars around the knob rise to meet it.
          const lift = Math.abs(i - at) > 8 ? 0 : 0.25 * Math.exp(-((i - at) ** 2) / 7)
          const l = lightOf(b.a)
          return <Bar key={b.a.id} x={b.x} w={b.w} h={Math.min(TALL, b.h * TALL * 0.8 * (1 + lift))} fill={`oklch(var(--bar-l) ${l.c.toFixed(3)} ${l.h.toFixed(0)})`} on={i === at} wrong={troubles.get(b.a.id)!.length > 0} />
        })}
      </svg>
      <i className={styles.slot} />
      <i className={styles.knob} style={{ transform: `translateX(${now.x}px)` }} />
    </div>
  )
}
