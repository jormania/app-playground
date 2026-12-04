// One drawn mark per app, in place of the registry emoji on the Cabinet's
// tiles. Emoji render differently on every platform (Noto on Android, Apple's
// on iOS, Segoe on Windows) and at wildly different visual weights, which is
// what made the grid read as a sticker sheet. These share one grammar: a 24px
// box, a 1.6 stroke, round caps and joins, currentColor, drawn to sit inside
// the same optical square, so they read as a set while each keeps the subject
// its emoji already stood for.
//
// Presentation only, keyed by `app.file`: the registry stays the single source
// of truth for which apps exist. An app with no mark here still appears,
// automatically, with a serif monogram on the same plate (see AppMark) —
// drawing one is a nicety for later, never a step in adding an app.

const S = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

const MARKS = {
  // InFlow — money moving: two waves
  'inflow-react.html': (
    <g {...S}>
      <path d="M3 9.5c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0" />
      <path d="M3 14.5c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0" />
    </g>
  ),
  // Mat Days — lotus
  'mat-days-react.html': (
    <g {...S}>
      <path d="M12 5.5c2 2.4 2.2 6.8 0 10.5-2.2-3.7-2-8.1 0-10.5z" />
      <path d="M12 16c-3.6 0-6.6-2.6-7.4-6.4 3.2.3 6 2.5 7.4 6.4z" />
      <path d="M12 16c3.6 0 6.6-2.6 7.4-6.4-3.2.3-6 2.5-7.4 6.4z" />
      <path d="M7 19h10" />
    </g>
  ),
  // The Long Listen — a violin's f-hole
  'long-listen-react.html': (
    <g {...S}>
      <path d="M15.2 5.6c-1.6-1.1-3.2-.2-3.2 2v8.8c0 2.2-1.6 3.1-3.2 2" />
      <path d="M10 12h4" />
      <circle cx="15.6" cy="6.4" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="8.4" cy="17.6" r="1.1" fill="currentColor" stroke="none" />
    </g>
  ),
  // KeyPath — an octave's worth of keys
  'keypath-react.html': (
    <g {...S}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M12 5v14M7.8 13v6M16.2 13v6" />
      <rect x="6.6" y="5" width="2.4" height="8" rx=".6" fill="currentColor" stroke="none" />
      <rect x="15" y="5" width="2.4" height="8" rx=".6" fill="currentColor" stroke="none" />
    </g>
  ),
  // Marquee — a ticket
  'marquee-react.html': (
    <g {...S}>
      <path d="M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4z" />
      <path d="M14.5 7.5v9" strokeDasharray="1.4 2" />
    </g>
  ),
  // Radar-B — a sweep with one blip
  'radar-b-react.html': (
    <g {...S}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 12l5.6-4.2" />
      <circle cx="8.3" cy="8.6" r="1.2" fill="currentColor" stroke="none" />
    </g>
  ),
  // Silva — a leaf
  'silva-react.html': (
    <g {...S}>
      <path d="M5 19C5 10.8 10.2 5 19 5c0 8.8-5.8 14-14 14z" />
      <path d="M5 19l8.5-8.5" />
    </g>
  ),
  // Lexi5 — a letter grid, a word running through it
  'lexi5-react.html': (
    <g fill="currentColor">
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={4.2 + col * 5.6}
            y={4.2 + row * 5.6}
            width="4.4"
            height="4.4"
            rx="1"
            opacity={row === 1 ? 1 : 0.3}
          />
        )),
      )}
    </g>
  ),
  // Fit Check — a hanger
  'fit-check-react.html': (
    <g {...S}>
      <path d="M10.2 6.6a1.8 1.8 0 1 1 1.8 1.8v1.2" />
      <path d="M12 9.6L3.6 15.8c-.7.5-.3 1.7.6 1.7h15.6c.9 0 1.3-1.2.6-1.7z" />
    </g>
  ),
  // WhereItWent — a budget pie
  'where-it-went-react.html': (
    <g {...S}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5V12l6.2 5.8" />
    </g>
  ),
  // Click Deck — a point-and-click cursor
  'click-deck-react.html': (
    <g {...S}>
      <path d="M7 3.8v14.4l3.7-3.6 2.6 5.6 2.4-1.1-2.6-5.5H18z" />
    </g>
  ),
  // Loom — a spool, its loose end running off
  'loom-react.html': (
    <g {...S}>
      <rect x="5.5" y="3.6" width="11" height="2.6" rx="1.3" />
      <rect x="5.5" y="17.8" width="11" height="2.6" rx="1.3" />
      <rect x="7.4" y="6.2" width="7.2" height="11.6" fill="currentColor" fillOpacity=".22" stroke="none" />
      <path d="M7.4 9.4h7.2M7.4 12h7.2M7.4 14.6h7.2" />
      <path d="M14.6 14.6c3 0 4.6 1.4 4.6 3.6 0 1.4-.8 2.2-2 2.2" />
    </g>
  ),
  // Daily Stoic — a portico
  'daily-stoic-react.html': (
    <g {...S}>
      <path d="M4 8.5L12 4.5l8 4z" />
      <path d="M7 11v6M12 11v6M17 11v6" />
      <path d="M4.5 19.5h15" />
    </g>
  ),
  // Wanderlist — a map pin
  'wanderlist-react.html': (
    <g {...S}>
      <path d="M12 20.5s-6-5.4-6-10.6a6 6 0 0 1 12 0c0 5.2-6 10.6-6 10.6z" />
      <circle cx="12" cy="9.9" r="2.2" />
    </g>
  ),
  // Yoru — a crescent and a star
  'yoru-react.html': (
    <g {...S}>
      <path d="M18.5 14.6A7.4 7.4 0 1 1 9.4 5.5a6 6 0 0 0 9.1 9.1z" />
      <path d="M17 4.5v3M15.5 6h3" />
    </g>
  ),
  // Law of the Day — scales
  'law-of-the-day-react.html': (
    <g {...S}>
      <path d="M12 4.5v15M8.5 19.5h7M5.5 7.5h13" />
      <path d="M5.5 7.5L3 13a2.6 2.6 0 0 0 5 0z" />
      <path d="M18.5 7.5L16 13a2.6 2.6 0 0 0 5 0z" />
    </g>
  ),
  // Tempo — a metronome
  'tempo-react.html': (
    <g {...S}>
      <path d="M6.8 19.5L10 4.5h4l3.2 15z" />
      <path d="M12 16l4.2-7.4" />
      <path d="M8.2 14h3" />
    </g>
  ),
  // Sol Odyssey — first light
  'sol-odysseys-react.html': (
    <g {...S}>
      <path d="M3.5 17.5h17" />
      <path d="M7.5 17.5a4.5 4.5 0 0 1 9 0" />
      <path d="M12 6.5v2.5M6.2 9.6l1.6 1.6M17.8 9.6l-1.6 1.6M3.8 13.5h1.8M18.4 13.5h1.8" />
    </g>
  ),
  // Touch Grass — a tarot card
  'touch-grass-react.html': (
    <g {...S}>
      <rect x="6" y="3.5" width="12" height="17" rx="1.8" />
      <path d="M12 8.2l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1z" />
    </g>
  ),
  // Journal of Delights — an orange slice
  'journal-of-delights-react.html': (
    <g {...S}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 5.6v12.8M6.5 8.8l11 6.4M6.5 15.2l11-6.4" />
    </g>
  ),
  // Kettlebell Training
  'kettlebell-training-react.html': (
    <g {...S}>
      <path d="M8.4 11.2V8.3a3.6 3.6 0 0 1 7.2 0v2.9" />
      <circle cx="12" cy="14.6" r="5.4" />
    </g>
  ),
  // Touch Grass · Original — blades of grass
  'touch-grass.html': (
    <g {...S}>
      <path d="M4 19.5h16" />
      <path d="M6.5 19.5c0-4.6.9-7.8 3-10.8" />
      <path d="M11 19.5c0-5.8 1.4-10 4.2-13.2" />
      <path d="M15.4 19.5c.4-3.8 1.8-6.6 4.1-8.6" />
    </g>
  ),
  // Touch Grass · Thrive — a blossom
  'touch-grass-vio.html': (
    <g {...S}>
      {[0, 72, 144, 216, 288].map((deg) => (
        <path key={deg} d="M12 11c-1.9-1.6-2.2-4.4 0-6.4 2.2 2 1.9 4.8 0 6.4z" transform={`rotate(${deg} 12 12.2)`} />
      ))}
      <circle cx="12" cy="12.2" r="1" fill="currentColor" stroke="none" />
    </g>
  ),
  // Touch Grass · Nora — Fuji
  'touch-grass-nora.html': (
    <g {...S}>
      <path d="M2.8 19L9.6 7.8h4.8L21.2 19z" />
      <path d="M8.1 10.3l1.7 1.6 1.1-1.1 1.1 1.1 1.1-1.1 1.1 1.1 1.7-1.6" />
    </g>
  ),
  // Codex Alchymicus — an alembic flask
  'kcd-codex.html': (
    <g {...S}>
      <path d="M9.8 4h4.4" />
      <path d="M10.5 4v5.6L5.4 17.8A1.6 1.6 0 0 0 6.8 20h10.4a1.6 1.6 0 0 0 1.4-2.2l-5.1-8.2V4" />
      <path d="M7.6 15h8.8" />
    </g>
  ),
}

export function hasMark(file) {
  return Object.hasOwn(MARKS, file)
}

/** The app's drawn mark, or its monogram where none has been drawn yet. */
export function AppMark({ app, className }) {
  const mark = MARKS[app.file]
  if (mark) {
    return (
      <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {mark}
      </svg>
    )
  }
  const initial = (app.title || '?').replace(/^the\s+/i, '').trim().charAt(0).toUpperCase()
  return <b className={className} data-monogram="">{initial}</b>
}
