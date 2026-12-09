import styles from './BreathGuide.module.css'

// The breathing practices' guide: a soft disc behind the countdown that grows
// through each inhale, shrinks through each exhale, and stays still through a
// hold — so you can follow the breath with your eyes half-closed instead of
// reading numbers. Driven by the same clock as the ring (the step's elapsed
// fraction), so it can't drift from the bells.
const SMALL = 0.5
const LARGE = 1

function ease(t) {
  return 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2
}

export function breathScale(kind, previousKind, elapsedFraction) {
  if (kind === 'inhale') return SMALL + (LARGE - SMALL) * ease(elapsedFraction)
  if (kind === 'exhale') return LARGE - (LARGE - SMALL) * ease(elapsedFraction)
  if (kind === 'hold') return previousKind === 'exhale' ? SMALL : LARGE
  return SMALL
}

export function BreathGuide({ kind, previousKind, elapsedFraction }) {
  const scale = breathScale(kind, previousKind, elapsedFraction)
  return (
    <div className={styles.guide} aria-hidden="true">
      <div className={styles.disc} data-kind={kind} style={{ transform: `scale(${scale})` }} />
    </div>
  )
}
