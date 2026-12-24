// Drag-free reordering controls — same marks as Tempo's ModePicker.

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

export function IconMore(props) {
  return (
    <svg {...base} strokeWidth={2.4} strokeLinecap="round" {...props} aria-hidden>
      <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconQrCode(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20.5 14v3M14 20.5h3M20.5 20.5v.01" />
    </svg>
  )
}

// ── Sort-mode marks ─────────────────────────────────────────────────────────
// Shown instead of the words below 560px, where four labels can't share a row
// with search (see App.module.css). Deliberately NOT arrows for Manual: the
// reorder button sits immediately to the right already wearing ↑↓, and two
// adjacent arrow glyphs meaning different things is worse than no icon at all.
// A–Z keeps its word — it's already as short as a mark.

export function IconManual(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  )
}

export function IconRecent(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function IconPopular(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8z" />
    </svg>
  )
}

// ── Header, search and sheet ────────────────────────────────────────────────

export function IconSearch(props) {
  return (
    <svg {...base} strokeWidth={1.8} {...props} aria-hidden>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </svg>
  )
}

export function IconClose(props) {
  return (
    <svg {...base} strokeWidth={2} {...props} aria-hidden>
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  )
}

export function IconSun(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </svg>
  )
}

export function IconMoon(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M19 14.6A7.6 7.6 0 1 1 9.4 5a6.1 6.1 0 0 0 9.6 9.6z" />
    </svg>
  )
}

export function IconArrowRight(props) {
  return (
    <svg {...base} strokeWidth={2} {...props} aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function IconDownload(props) {
  return (
    <svg {...base} strokeWidth={2} {...props} aria-hidden>
      <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
    </svg>
  )
}

export function IconCheck(props) {
  return (
    <svg {...base} strokeWidth={2.2} {...props} aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

// The Cone of Cold snowflake — same three strokes as public/cabinet-logo.svg,
// redrawn in currentColor so it follows the theme's blue.
export function BrandMark(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round" {...props} aria-hidden>
      <path d="M32 13v38M48 22L16 42M48 42L16 22" />
    </svg>
  )
}

export function IconArrowLeft(props) {
  return (
    <svg {...base} strokeWidth={1.8} {...props} aria-hidden>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}

/** Spending: a small stack of coins, one set apart. Drawn for the header alone. */
export function IconCoins(props) {
  return (
    <svg {...base} strokeWidth={1.5} {...props} aria-hidden>
      <ellipse cx="9" cy="10" rx="6" ry="2.6" fill="currentColor" fillOpacity=".18" />
      <path d="M3 10v3.4C3 14.8 5.7 16 9 16s6-1.2 6-2.6V10" />
      <path d="M3 13.4v3.4C3 18.2 5.7 19.4 9 19.4s6-1.2 6-2.6v-3.4" />
      <circle cx="18" cy="6.6" r="3.2" fill="currentColor" fillOpacity=".18" />
      <path d="M18 5.4v2.4" />
    </svg>
  )
}

// "All my apps": two sliders, for what is set once and holds everywhere.
export function IconSliders(props) {
  return (
    <svg {...base} {...props} aria-hidden>
      <path d="M4 8h9M18.5 8H20M4 16h1.5M11 16h9" />
      <circle cx="15.75" cy="8" r="2.75" />
      <circle cx="8.25" cy="16" r="2.75" />
    </svg>
  )
}
