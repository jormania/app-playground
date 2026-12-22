import { useMemo } from 'react'
import { BREATH_BOX, breathPath } from '../lib/breathLine'
import styles from './BreathLine.module.css'

const WORDS = {
  478: 'in for 4, hold for 7, out for 8',
  exhale: 'in for 4, out for 6, and longer as you drift: up to 11',
}

/** The chosen breath as a line that rises and falls, so a pattern can be seen
 *  before it is lain down with. The idea is Tempo's rhythm line. */
export default function BreathLine({ mode }) {
  const d = useMemo(() => breathPath(mode), [mode])
  return (
    <div className={styles.breath}>
      <svg viewBox={`0 0 ${BREATH_BOX.width} ${BREATH_BOX.height}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={d} vectorEffect="non-scaling-stroke" />
      </svg>
      <span>{WORDS[mode] ?? WORDS.exhale}</span>
    </div>
  )
}
