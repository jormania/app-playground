import { useMemo } from 'react'
import { LINE, rhythmKnots, rhythmPage, rhythmPath, rhythmPoint } from '../lib/rhythm'
import styles from './RhythmTrack.module.css'

/** The running session as an open line, bold enough to follow from a couple of
 *  metres: dark behind you, lighter ahead, with a bead where you are. Decorative: the words around it say the same. */
export function RhythmTrack({ segments, index, stepFraction }) {
  const { start, steps, at, more, earlier } = rhythmPage(segments, index, stepFraction)
  // The line only changes when the page turns, not on every tick.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const knots = useMemo(() => rhythmKnots(steps, 0.008), [segments, start])
  const line = useMemo(() => rhythmPath(knots), [knots])
  const bead = rhythmPoint(knots, at)
  const box = { viewBox: `0 0 ${LINE.width} ${LINE.height}`, preserveAspectRatio: 'none' }
  return (
    <div className={styles.track} data-more={more ? '' : undefined} data-earlier={earlier ? '' : undefined} aria-hidden="true">
      <svg {...box} className={styles.ahead}>
        <path d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <svg {...box} className={styles.behind} style={{ clipPath: `inset(-6px ${100 - bead.left}% -6px -6px)` }}>
        <path d={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className={styles.bead} style={{ left: `${bead.left}%`, top: `${bead.top}%` }} />
    </div>
  )
}
