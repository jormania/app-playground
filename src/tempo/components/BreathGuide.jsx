import styles from './BreathGuide.module.css'

// The breathing practices' guide: a circle round the countdown that widens
// through each inhale, narrows through each exhale, and stays still through a
// hold, so you can follow the breath without reading numbers. An outline that
// never crosses the digits, so they always sit on the plain page. Driven by the
// same clock as the ring (the step's elapsed fraction), so it can't drift from
// the bells.
const SMALL = 0.84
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
