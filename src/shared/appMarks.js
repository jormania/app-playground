// App marks and plate colours — one source for every page that shows an app's
// icon: The Cabinet (React, src/cabinet/components/marks.jsx) and the front
// page (index.html, plain DOM). Both draw from the strings below, so the two
// can't drift into separate sets of artwork.
//
// A mark replaces the registry emoji. Emoji render differently on every
// platform (Noto on Android, Apple's on iOS, Segoe on Windows) and at wildly
// different visual weights, which made a grid of them read as a sticker sheet.
// These share one grammar: a 24px box, a 1.6 stroke, round caps and joins,
// currentColor, drawn to sit inside the same optical square, so they read as a
// set while each keeps the subject its emoji already stood for.
//
// Presentation only, keyed by `app.file`: src/apps-registry.js stays the single
// source of truth for which apps exist. An app with no mark here still appears
// on both pages, with a serif monogram on the same plate — drawing one is a
// nicety for later, never a step in adding an app.
//
// Each mark is static SVG markup written in this file (never built from
// registry text), which is what makes it safe to hand to innerHTML /
// dangerouslySetInnerHTML.

const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'

/** A stroked group in the shared grammar. */
const g = (...children) => `<g ${STROKE}>${children.join('')}</g>`
const path = (d, extra = '') => `<path d="${d}"${extra ? ' ' + extra : ''}/>`
const circle = (cx, cy, r, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}"${extra ? ' ' + extra : ''}/>`
const rect = (x, y, w, h, rx, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx == null ? '' : ` rx="${rx}"`}${extra ? ' ' + extra : ''}/>`
/** A solid accent inside a stroked mark (a dot, a black key). */
const SOLID = 'fill="currentColor" stroke="none"'

const MARKS = {
  // End Credits — a screen: two lines of names, and a subtitle under them
  'end-credits-react.html': g(
    rect(2.8, 4.6, 18.4, 14.8, '.6'),
    path('M9.6 8.6h4.8M8 11.4h8'),
    path('M6.8 15.6h10.4', 'stroke-width="2.4"'),
  ),
  // Marginalia — an open book, with the pencil's line down its margin
  'marginalia-react.html': g(
    path('M12 6.2C9.8 4.6 6.7 4.2 3.5 4.7v13.6c3.2-.5 6.3-.1 8.5 1.5 2.2-1.6 5.3-2 8.5-1.5V4.7c-3.2-.5-6.3-.1-8.5 1.5zM12 6.2v13.6'),
    path('M15.3 8.3v7'),
  ),
  // Liner Notes — a barcode, one bar running on below the rest
  'liner-notes-react.html': g(
    path('M3.8 5v12M11 5v12M13.8 5v12M20.2 5v12M17 5v15'),
    rect(6.3, 4.4, 2.6, 13.2, '.4', SOLID),
  ),
  // InFlow — money moving: two waves
  'inflow-react.html': g(
    path('M3 9.5c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0'),
    path('M3 14.5c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0'),
  ),
  // Mat Days — lotus
  'mat-days-react.html': g(
    path('M12 5.5c2 2.4 2.2 6.8 0 10.5-2.2-3.7-2-8.1 0-10.5z'),
    path('M12 16c-3.6 0-6.6-2.6-7.4-6.4 3.2.3 6 2.5 7.4 6.4z'),
    path('M12 16c3.6 0 6.6-2.6 7.4-6.4-3.2.3-6 2.5-7.4 6.4z'),
    path('M7 19h10'),
  ),
  // The Long Listen — a violin's f-hole
  'long-listen-react.html': g(
    path('M15.2 5.6c-1.6-1.1-3.2-.2-3.2 2v8.8c0 2.2-1.6 3.1-3.2 2'),
    path('M10 12h4'),
    circle(15.6, 6.4, 1.1, SOLID),
    circle(8.4, 17.6, 1.1, SOLID),
  ),
  // KeyPath — an octave's worth of keys
  'keypath-react.html': g(
    rect(3.5, 5, 17, 14, 2),
    path('M12 5v14M7.8 13v6M16.2 13v6'),
    rect(6.6, 5, 2.4, 8, '.6', SOLID),
    rect(15, 5, 2.4, 8, '.6', SOLID),
  ),
  // Marquee — a ticket
  'marquee-react.html': g(
    path('M3.5 7h17v3a2 2 0 0 0 0 4v3h-17v-3a2 2 0 0 0 0-4z'),
    path('M14.5 7.5v9', 'stroke-dasharray="1.4 2"'),
  ),
  // Radar-B — a sweep with one blip
  'radar-b-react.html': g(
    circle(12, 12, 8.5),
    circle(12, 12, 4.5),
    path('M12 12l5.6-4.2'),
    circle(8.3, 8.6, 1.2, SOLID),
  ),
  // Silva — a leaf
  'silva-react.html': g(
    path('M5 19C5 10.8 10.2 5 19 5c0 8.8-5.8 14-14 14z'),
    path('M5 19l8.5-8.5'),
  ),
  // Lexi5 — a letter grid, a word running through it
  'lexi5-react.html': `<g fill="currentColor">${[0, 1, 2]
    .flatMap((row) =>
      [0, 1, 2].map((col) =>
        rect(+(4.2 + col * 5.6).toFixed(1), +(4.2 + row * 5.6).toFixed(1), 4.4, 4.4, 1, `opacity="${row === 1 ? 1 : 0.3}"`),
      ),
    )
    .join('')}</g>`,
  // Fit Check — a hanger
  'fit-check-react.html': g(
    path('M10.2 6.6a1.8 1.8 0 1 1 1.8 1.8v1.2'),
    path('M12 9.6L3.6 15.8c-.7.5-.3 1.7.6 1.7h15.6c.9 0 1.3-1.2.6-1.7z'),
  ),
  // WhereItWent — a budget pie
  'where-it-went-react.html': g(
    circle(12, 12, 8.5),
    path('M12 3.5V12l6.2 5.8'),
  ),
  // Click Deck — a point-and-click cursor
  'click-deck-react.html': g(
    path('M7 3.8v14.4l3.7-3.6 2.6 5.6 2.4-1.1-2.6-5.5H18z'),
  ),
  // Loom — a spool, its loose end running off
  'loom-react.html': g(
    rect(5.5, 3.6, 11, 2.6, 1.3),
    rect(5.5, 17.8, 11, 2.6, 1.3),
    rect(7.4, 6.2, 7.2, 11.6, null, 'fill="currentColor" fill-opacity=".22" stroke="none"'),
    path('M7.4 9.4h7.2M7.4 12h7.2M7.4 14.6h7.2'),
    path('M14.6 14.6c3 0 4.6 1.4 4.6 3.6 0 1.4-.8 2.2-2 2.2'),
  ),
  // Daily Stoic — a portico
  'daily-stoic-react.html': g(
    path('M4 8.5L12 4.5l8 4z'),
    path('M7 11v6M12 11v6M17 11v6'),
    path('M4.5 19.5h15'),
  ),
  // Wanderlist — a map pin
  'wanderlist-react.html': g(
    path('M12 20.5s-6-5.4-6-10.6a6 6 0 0 1 12 0c0 5.2-6 10.6-6 10.6z'),
    circle(12, 9.9, 2.2),
  ),
  // Yoru — a crescent and a star
  'yoru-react.html': g(
    path('M18.5 14.6A7.4 7.4 0 1 1 9.4 5.5a6 6 0 0 0 9.1 9.1z'),
    path('M17 4.5v3M15.5 6h3'),
  ),
  // Law of the Day — scales
  'law-of-the-day-react.html': g(
    path('M12 4.5v15M8.5 19.5h7M5.5 7.5h13'),
    path('M5.5 7.5L3 13a2.6 2.6 0 0 0 5 0z'),
    path('M18.5 7.5L16 13a2.6 2.6 0 0 0 5 0z'),
  ),
  // Tempo — a metronome
  'tempo-react.html': g(
    path('M6.8 19.5L10 4.5h4l3.2 15z'),
    path('M12 16l4.2-7.4'),
    path('M8.2 14h3'),
  ),
  // Sol Odyssey — first light
  'sol-odysseys-react.html': g(
    path('M3.5 17.5h17'),
    path('M7.5 17.5a4.5 4.5 0 0 1 9 0'),
    path('M12 6.5v2.5M6.2 9.6l1.6 1.6M17.8 9.6l-1.6 1.6M3.8 13.5h1.8M18.4 13.5h1.8'),
  ),
  // Touch Grass — a tarot card
  'touch-grass-react.html': g(
    rect(6, 3.5, 12, 17, 1.8),
    path('M12 8.2l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1z'),
  ),
  // Journal of Delights — an orange slice
  'journal-of-delights-react.html': g(
    circle(12, 12, 8.5),
    path('M12 5.6v12.8M6.5 8.8l11 6.4M6.5 15.2l11-6.4'),
  ),
  // Kettlebell Training
  'kettlebell-training-react.html': g(
    path('M8.4 11.2V8.3a3.6 3.6 0 0 1 7.2 0v2.9'),
    circle(12, 14.6, 5.4),
  ),
  // Touch Grass · Original — blades of grass
  'touch-grass.html': g(
    path('M4 19.5h16'),
    path('M6.5 19.5c0-4.6.9-7.8 3-10.8'),
    path('M11 19.5c0-5.8 1.4-10 4.2-13.2'),
    path('M15.4 19.5c.4-3.8 1.8-6.6 4.1-8.6'),
  ),
  // Touch Grass · Thrive — a blossom
  'touch-grass-vio.html': g(
    ...[0, 72, 144, 216, 288].map((deg) =>
      path('M12 11c-1.9-1.6-2.2-4.4 0-6.4 2.2 2 1.9 4.8 0 6.4z', `transform="rotate(${deg} 12 12.2)"`),
    ),
    circle(12, 12.2, 1, SOLID),
  ),
  // Touch Grass · Nora — Fuji
  'touch-grass-nora.html': g(
    path('M2.8 19L9.6 7.8h4.8L21.2 19z'),
    path('M8.1 10.3l1.7 1.6 1.1-1.1 1.1 1.1 1.1-1.1 1.1 1.1 1.7-1.6'),
  ),
  // Codex Alchymicus — an alembic flask
  'kcd-codex.html': g(
    path('M9.8 4h4.4'),
    path('M10.5 4v5.6L5.4 17.8A1.6 1.6 0 0 0 6.8 20h10.4a1.6 1.6 0 0 0 1.4-2.2l-5.1-8.2V4'),
    path('M7.6 15h8.8'),
  ),
}

export function hasMark(file) {
  return Object.hasOwn(MARKS, file)
}

/** The inner markup (one <g>) of an app's drawn mark, or '' if none yet. */
export function markMarkup(file) {
  return hasMark(file) ? MARKS[file] : ''
}

/** The serif initial shown in place of a mark; a leading "The" is skipped. */
export function monogram(title) {
  return (title || '?').replace(/^the\s+/i, '').trim().charAt(0).toUpperCase() || '?'
}

/** Escapes text for HTML content and double- or single-quoted attributes. */
export const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** For non-React pages: the whole mark (an <svg>, or a monogram <b>) as HTML.
 *  Same element and attributes AppMark renders in the Cabinet. */
export function appMarkHtml(app, className = '') {
  const cls = className ? ` class="${escapeHtml(className)}"` : ''
  const inner = markMarkup(app.file)
  if (inner) return `<svg${cls} viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`
  return `<b${cls} data-monogram="">${escapeHtml(monogram(app.title))}</b>`
}

// ── Plate colour ─────────────────────────────────────────────────────────────
// Each plate's colour comes from the `iconBg` the app already carries in the
// registry, so there is no second palette to keep in step. Those values were
// picked one at a time and range from a 0%-chroma grey (Daily Stoic) to neon
// cyan (Click Deck); used raw they make a grid of mismatched weights. Only the
// hue is kept, and saturation is clamped into a narrow band, so every plate
// gets the same lightness and similar weight while still reading as its own
// app. Lightness is set per theme in each page's CSS, from --app-h / --app-s.

// The Cabinet's own gold, for an app with no usable hue (missing or grey).
const FALLBACK = { h: 38, s: 22 }

function parseColor(value) {
  if (typeof value !== 'string') return null
  const rgb = value.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
  if (rgb) return rgb.slice(1, 4).map(Number)
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16))
  return null
}

/** { h: 0–360, s: 12–58 } for an app's registry `iconBg`. */
export function appHue(iconBg) {
  const rgb = parseColor(iconBg)
  if (!rgb) return FALLBACK
  const [r, g, b] = rgb.map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d < 0.02) return FALLBACK
  const s = d / (1 - Math.abs(2 * l - 1))
  let h
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  h = Math.round((h * 60 + 360) % 360)
  return { h, s: Math.round(Math.min(58, Math.max(12, s * 100 * 0.6))) }
}

/** Inline custom properties for a plate, as a React style object. */
export function hueStyle(iconBg) {
  const { h, s } = appHue(iconBg)
  return { '--app-h': h, '--app-s': s }
}
