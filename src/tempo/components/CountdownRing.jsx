import styles from './CountdownRing.module.css'

const RADIUS = 43
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
// Thick enough to read at a glance in direct sunlight, where a thin line goes
// first, and from across a room mid-workout.
const STROKE_WIDTH = 6.5
const FACE_RADIUS = RADIUS - STROKE_WIDTH / 2 - 2

// What a step asks of you, told by depth and not by hue: `effort` fills the
// face, `steady` tints it, `ease` leaves it almost empty. That difference
// survives distance, sun and colour-blindness, where a change of hue may not.
const TONE_BY_KIND = {
  active: 'effort',
  focus: 'steady',
  sit: 'steady',
  inhale: 'steady',
  hold: 'steady',
  exhale: 'steady',
  walk: 'ease',
  rest: 'ease',
  prepare: 'ease',
}

export function toneOf(kind) {
  return TONE_BY_KIND[kind] ?? 'steady'
}

// The last quarter of a Move turns the arc warm: the kick, seen without reading
// the clock. The only place the app uses that colour.
export function isLastStretch(kind, fractionRemaining) {
  return kind === 'active' && fractionRemaining > 0 && fractionRemaining <= 0.25
}

// A circular countdown, depleting clockwise as the segment elapses — the
// strongest visual anchor on the screen you spend the most time looking at.
// Tempo-local (not DS): it's specific to "a fraction of a countdown", single
// caller. Promote it into src/ds/ if a second app ever wants a generic ring.
// `dimmed` (a paused session) fades the arc and the centre, so a glance from
// across the room tells a stopped clock from a running one.
// `backdrop` (the breathing guide) is drawn on the face, under the text.
export function CountdownRing({ fractionRemaining, kind, pulsing = false, dimmed = false, backdrop = null, children }) {
  const clamped = Math.min(1, Math.max(0, fractionRemaining))
  // Negative, not (1 - clamped): a positive offset here reveals the arc
  // starting at 12 o'clock and eats it away from the *far* end backwards,
  // which reads as counterclockwise depletion. Negating it eats the arc
  // starting at 12 o'clock instead, so the ring empties clockwise.
  const offset = -CIRCUMFERENCE * (1 - clamped)

  // The arc's moving end, where a small bright bead sits: the eye finds a
  // moving point faster than an arc's length. The SVG is rotated -90deg, so
  // angle 0 is 12 o'clock and the end travels clockwise as the ring empties.
  const angle = (1 - clamped) * 2 * Math.PI
  const beadX = 50 + RADIUS * Math.cos(angle)
  const beadY = 50 + RADIUS * Math.sin(angle)

  return (
    <div
      className={`${styles.wrap} ${dimmed ? styles.dimmed : ''} ${pulsing ? styles.pulsing : ''}`}
      data-tone={toneOf(kind)}
      data-last={isLastStretch(kind, clamped) ? '' : undefined}
    >
      <svg viewBox="0 0 100 100" className={styles.svg} aria-hidden>
        <circle cx="50" cy="50" r={FACE_RADIUS} className={styles.face} />
        <circle cx="50" cy="50" r={RADIUS} strokeWidth={STROKE_WIDTH} className={styles.track} fill="none" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          strokeWidth={STROKE_WIDTH}
          fill="none"
          className={styles.progress}
          style={{ strokeDasharray: CIRCUMFERENCE, strokeDashoffset: offset }}
        />
        {clamped > 0 && <circle cx={beadX} cy={beadY} r={2} className={styles.bead} />}
      </svg>
      {backdrop}
      <div className={styles.content}>{children}</div>
    </div>
  )
}
