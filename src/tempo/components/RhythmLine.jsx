import { useMemo } from 'react'
import { LINE, rhythmKnots, rhythmPath } from '../lib/rhythm'
import styles from './RhythmLine.module.css'

/** A session as one line, for the screens you hold in your hand (RhythmTrack is
 *  the running one). Decorative: the words beside it say the same. */
export function RhythmLine({ segments, className = '' }) {
  const d = useMemo(() => rhythmPath(rhythmKnots(segments)), [segments])
  if (!d) return null
  return (
    <svg
      className={`${styles.line} ${className}`}
      viewBox={`0 0 ${LINE.width} ${LINE.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={d} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
