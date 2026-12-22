const base = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

// Guide — an open book.
export function IconGuide(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M12 7c-1.7-1-3.7-1.4-5.7-1.1A1 1 0 0 0 5.5 7v9.2c0 .6.5 1.05 1.1.95 1.8-.3 3.6.1 5.4 1.05 1.8-.95 3.6-1.35 5.4-1.05.6.1 1.1-.35 1.1-.95V7a1 1 0 0 0-.8-1.1C15.7 5.6 13.7 6 12 7Z" />
      <path d="M12 7v9.5" />
    </svg>
  )
}

// Settings — a gear: eight short teeth round a ring, hub open.
export function IconSettings(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.2v2.3M12 18.5v2.3M3.2 12h2.3M18.5 12h2.3M5.78 5.78l1.63 1.63M16.59 16.59l1.63 1.63M5.78 18.22l1.63-1.63M16.59 7.41l1.63-1.63" />
      <circle cx="12" cy="12" r="6.3" />
    </svg>
  )
}

// Record — a small grid of marks, one of them filled: the ledger of 48.
export function IconRecord(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="7" cy="7" r="2.6" fill="currentColor" />
      <circle cx="17" cy="7" r="2.6" />
      <circle cx="7" cy="17" r="2.6" />
      <circle cx="17" cy="17" r="2.6" />
    </svg>
  )
}

// Difficulty — a rising meter of stacked chevrons, lit up to the current level
// (1–3).
export function IconDifficulty({ level = 1, ...props }) {
  const dim = 0.26
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M6 17l6-3.4 6 3.4" strokeOpacity={level >= 1 ? 1 : dim} />
      <path d="M6 12l6-3.4 6 3.4" strokeOpacity={level >= 2 ? 1 : dim} />
      <path d="M6 7l6-3.4 6 3.4" strokeOpacity={level >= 3 ? 1 : dim} />
    </svg>
  )
}
