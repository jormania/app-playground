import { useMemo } from 'react'
import { LINE, rhythmKnots, rhythmPath, rhythmPoint } from '../lib/rhythm'
import styles from './RhythmLine.module.css'

/** A session as one line. With `elapsed` (0–1) the part behind you is drawn in
 *  and a bead marks where you are. Decorative: the words beside it say the same. */
export function RhythmLine({ segments, elapsed = null, className = '' }) {
  const knots = useMemo(() => rhythmKnots(segments), [segments])
  const d = useMemo(() => rhythmPath(knots), [knots])
  if (!d) return null
  const at = elapsed == null ? null : rhythmPoint(knots, elapsed)
  const line = (
    <svg viewBox={`0 0 ${LINE.width} ${LINE.height}`} preserveAspectRatio="none">
      <path d={d} vectorEffect="non-scaling-stroke" />
    </svg>
  )
  return (
    <div className={`${styles.line} ${className}`} data-live={at ? '' : undefined} aria-hidden="true">
      {line}
      {at && (
        <>
          <div className={styles.done} style={{ clipPath: `inset(-4px ${100 - at.left}% -4px 0)` }}>{line}</div>
          <span className={styles.bead} style={{ left: `${at.left}%`, top: `${at.top}%` }} />
        </>
      )}
    </div>
  )
}
