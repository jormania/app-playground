import { useEffect, useState } from 'react'
import { gb } from '../lib/words'
import styles from '../styles/stage.module.css'

const SWING = 48
const on = (part: number, r: number) => { const a = ((-90 + (part * 2 - 1) * SWING) * Math.PI) / 180; return [100 + r * Math.cos(a), 118 + r * Math.sin(a)] as const }
const arc = (from: number, to: number, r: number) => { const [[x, y], [u, v]] = [on(from, r), on(to, r)]; return `M${x.toFixed(2)} ${y.toFixed(2)} A${r} ${r} 0 0 1 ${u.toFixed(2)} ${v.toFixed(2)}` }

/** The room on the card, on the face of a level meter. Its last tenth is where it gets tight. */
export function Meter({ used, size }: { used: number; size: number }) {
  const part = Math.max(0, Math.min(1, used / size))
  // It starts at rest and swings up, once.
  const [now, setNow] = useState(0)
  useEffect(() => { const f = requestAnimationFrame(() => setNow(part)); return () => cancelAnimationFrame(f) }, [part])
  const marks = [0, 0.25, 0.5, 0.75, 1]
  return (
    <div className={styles.meter} role="img" aria-label={`${Math.round(part * 100)}% full: ${gb(used)} of ${gb(size)}`}>
      <svg viewBox="0 0 200 104" aria-hidden="true">
        <path d={arc(0, 0.9, 84)} className={styles.scale} />
        <path d={arc(0.905, 1, 84)} className={styles.tight} />
        {Array.from({ length: 41 }, (_, i) => { const p = i / 40; const [[x, y], [u, v]] = [on(p, 84), on(p, i % 10 ? 80 : 75)]; return <path key={i} d={`M${x} ${y}L${u} ${v}`} className={p > 0.9 ? styles.tight : styles.tick} /> })}
        {marks.map((m) => { const [x, y] = on(m, 94); return <text key={m} x={x} y={y + 2} textAnchor="middle">{Math.round((size * m) / 1e9)}</text> })}
        <text x="100" y="66" textAnchor="middle" className={styles.unit}>GB</text>
        <g className={styles.needle} style={{ transform: `rotate(${(now * 2 - 1) * SWING}deg)` }}><path d="M100 118 V38" /></g>
      </svg>
    </div>
  )
}
