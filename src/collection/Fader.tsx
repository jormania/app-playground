import { memo, useMemo, useRef } from 'react'
import { useWidth } from '../shared/useWidth'
import { useLook } from './look'

const TALL = 74
const FOOT = 34
export interface Bar {
  id: string
  /** 0 to 1. */
  tall: number
  colour: string
  /** Air before it, in bars: another artist, another kind. */
  gap?: number
  /** How much of it is filled, from the foot; the rest is faint. All of it where nothing is said. */
  part?: number
  /** A mark under it, in the colour given. */
  mark?: string
}
/** On its own, so that a flick redraws the few bars that move and not every one there is. */
const Drawn = memo(function Drawn({ x, w, h, fill, part, on, mark }: { x: number; w: number; h: number; fill: string; part: number; on: boolean; mark?: string }) {
  const rx = Math.min(3, w / 2)
  return (
    <g>
      {part < 1 && <rect x={x - w / 2} y={TALL - h} width={w} height={h} rx={rx} fill={fill} opacity={on ? 0.5 : 0.3} />}
      {part > 0 && <rect x={x - w / 2} y={TALL - h * part} width={w} height={h * part} rx={rx} fill={fill} opacity={on ? 1 : 0.72} />}
      {mark && <circle cx={x} cy={TALL + 8} r={Math.max(2, Math.min(3.2, w / 2))} fill={mark} />}
    </g>
  )
})

/** Everything at once under what you flick through: a bar each, and a knob to pull along them. */
export function Fader({ bars: all, at, to, open, label, says }: { bars: Bar[]; at: number; to: (i: number) => void; open: () => void; label: string; /** The one in front, for who can't see it. */ says: string }) {
  const styles = useLook()
  const [box, width] = useWidth<HTMLDivElement>(340)
  const bars = useMemo(() => {
    const gap = (i: number) => (i ? all[i].gap ?? 0 : 0)
    const total = all.reduce((s, _, i) => s + 1 + gap(i), 0) || 1
    const step = Math.min(width / total, 26)
    let x = (width - step * total) / 2
    return all.map((b, i) => { x += gap(i) * step; const r = { b, x: x + step / 2, w: Math.max(1, step * 0.66) }; x += step; return r })
  }, [all, width])
  const nearest = (clientX: number) => { const x = clientX - box.current!.getBoundingClientRect().left; return bars.reduce((best, b, i) => (Math.abs(b.x - x) < Math.abs(bars[best].x - x) ? i : best), 0) }
  const now = bars[Math.min(at, bars.length - 1)]
  // A finger that only scrolls the page passes over it: it is pulled once it goes sideways, or pressed.
  const touch = useRef<number | null>(null)
  if (!now) return null
  return (
    <div
      ref={box} className={styles.fader} role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={bars.length} aria-valuenow={at + 1} aria-valuetext={says} style={{ height: TALL + FOOT }}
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
        {bars.map(({ b, x, w }, i) => {
          // The bars around the knob rise to meet it.
          const lift = Math.abs(i - at) > 8 ? 0 : 0.25 * Math.exp(-((i - at) ** 2) / 7)
          return <Drawn key={b.id} x={x} w={w} h={Math.min(TALL, b.tall * TALL * 0.8 * (1 + lift))} fill={b.colour} part={b.part ?? 1} on={i === at} mark={b.mark} />
        })}
      </svg>
      <i className={styles.slot} />
      <i className={styles.knob} style={{ transform: `translateX(${now.x}px)` }} />
    </div>
  )
}
