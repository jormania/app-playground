// Small line-style SVG glyphs for the toolbar — icon-only controls, so a
// tooltip (title/aria-label, sourced from the lexicon) carries the meaning
// instead of a visible text label. Same drawing convention as the rest of the
// app's unicode glyphs: draw in `currentColor` at 1em so they inherit size/tint.
const base = {
  width: '1em', height: '1em', viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
  'aria-hidden': true, focusable: false,
}

// Unwoven-only filter — an open knot, echoing the thread row's own circle.
export const UnwovenIcon = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="7.5" /></svg>
)
// Re-warp (carry-over) — a rewind/circular-arrow, the past-weeks sweep.
export const RewarpIcon = (p) => (
  <svg {...base} {...p}><path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3L3.5 8" /><path d="M3.5 3.7V8h4.3" /></svg>
)
// Rhythm — a wave/pulse: your daily pattern, already known.
export const RhythmIcon = (p) => (
  <svg {...base} {...p}><path d="M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0" /></svg>
)
