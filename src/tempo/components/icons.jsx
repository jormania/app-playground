// Calm, cohesive line marks — all 24×24, currentColor stroke, rounded caps.
// Deliberately organic/quiet rather than mechanical (no gears, no wrench).

const base = {
  width: 28,
  height: 28,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

export function IconPause(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <rect x="7" y="5" width="4" height="14" rx="1.6" />
      <rect x="14" y="5" width="4" height="14" rx="1.6" />
    </svg>
  )
}

// Player controls — Resume, Skip, and Exit (default + armed-to-confirm). Solid
// and bold by default, on purpose: they sit right above an uppercase bold
// label on the same box, and need to read as one unit with it, not a faint
// decoration floating above the real content.
export function IconPlay(props) {
  return (
    <svg {...base} {...props} fill="currentColor" stroke="none" aria-hidden>
      <path d="M7 4.5v15l13-7.5-13-7.5Z" />
    </svg>
  )
}

export function IconSkipForward(props) {
  return (
    <svg {...base} {...props} fill="currentColor" stroke="none" aria-hidden>
      <path d="M3 6l8 6-8 6V6Z" />
      <path d="M12 6l8 6-8 6V6Z" />
    </svg>
  )
}

// Back — Skip's mirror image.
export function IconSkipBack(props) {
  return (
    <svg {...base} {...props} fill="currentColor" stroke="none" aria-hidden>
      <path d="M21 6l-8 6 8 6V6Z" />
      <path d="M12 6l-8 6 8 6V6Z" />
    </svg>
  )
}

// Exit — a door frame with an arrow stepping out through it (the universal
// exit-sign shape), not a raw "X" — reads as "leave", not "delete/error".
// Stays a line mark (a compound shape like this doesn't read well solid at
// this size) but bolder than the app's other outline icons for the same reason.
export function IconExitDoor(props) {
  return (
    <svg {...base} {...props} strokeWidth={2.2} aria-hidden>
      <path d="M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" />
      <path d="M10 12h9" />
      <path d="M16 8l4 4-4 4" />
    </svg>
  )
}

// Confirm — the second tap of the exit-confirm pair; a plain check rather
// than a second door, so it reads as "yes, do it" not "another destination".
export function IconConfirm(props) {
  return (
    <svg {...base} {...props} strokeWidth={2.4} aria-hidden>
      <path d="M5 13l4 4L19 7" />
    </svg>
  )
}

// A clock face, for a length of time.
export function IconFocus(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12V7" />
      <path d="M12 12h4" />
    </svg>
  )
}

// Reorder — up/down arrows, for the drag-free "change order" control.
export function IconReorder(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M7 20V6" />
      <path d="M4 9l3-3 3 3" />
      <path d="M17 4v14" />
      <path d="M14 15l3 3 3-3" />
    </svg>
  )
}

// Settings — a hex bolt-head with a hole through the middle. Deliberately not
// a radiating/starburst shape (too close to the sun/theme glyph at this size).
export function IconSettings(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M12 3.2 19.2 7.6v8.8L12 20.8 4.8 16.4V7.6Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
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

// Stemmed move arrows — clear "move this up / down" signalling for reordering.
export function IconArrowUp(props) {
  return (
    <svg {...base} strokeWidth={2} {...props} aria-hidden>
      <path d="M12 5v14M6 11l6-6 6 6" />
    </svg>
  )
}

export function IconArrowDown(props) {
  return (
    <svg {...base} strokeWidth={2} {...props} aria-hidden>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  )
}

// The Tempo mark — an open ring (breath/rhythm) with a settling bead.
export function TempoMark(props) {
  return (
    <svg width={30} height={30} viewBox="0 0 24 24" fill="none" aria-hidden {...props}>
      <path
        d="M20 12a8 8 0 1 1-4-6.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </svg>
  )
}

// Theme — a sun by day, a moon by night: the theme you are in.
export function IconSun(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2M12 19.2v2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M2.8 12h2M19.2 12h2M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4" />
    </svg>
  )
}

export function IconMoon(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2Z" />
    </svg>
  )
}
