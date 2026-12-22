// Theme system: Wanderlist's own pair, Atlas day and night (palette.css, 2026-12-22), then the
// six palettes brought over from Journal of Delights. Plain JS — this app is not typechecked.
//
// The chosen preset lives in the `wanderlist_theme` localStorage key. The header button
// CYCLES through PRESETS in order — the list strictly alternates dark↔light, so every
// press flips the mode and the sun/moon glyph (the mode you'll switch TO) stays truthful.
//
// Each preset is a full `[data-theme="<id>"]` palette in palette.css, in the design system's
// --color-* names, which the shared city design (src/city) reads. Keep the id list +
// bar colours here in step with the inline FOUC script in wanderlist-react.html and the
// guide (public/wanderlist-guide.html), which map a preset to its light/dark MODE only.
import { systemPrefersDark } from '../shared/theme.ts'

/** @typedef {'light' | 'dark'} Mode */
/** @typedef {'atlas-day'|'atlas-night'|'solarized-dark'|'solarized-light'|'octagon'|'quiet-light'|'spectrum'|'filter-sun'} PresetId */

export const THEME_KEY = 'wanderlist_theme'

/**
 * Presets in CYCLE ORDER — Atlas first, then interleaved so each header press flips
 * dark↔light. `barColor` is the mobile browser-chrome colour (the palette's canvas).
 * `swatch` is `[canvas, accent, ink]` — the only place raw hex is legitimate outside the
 * `[data-theme]` blocks in palette.css, since it's a colour PREVIEW of the palette for
 * the Settings theme picker (the same swatch-of-itself exception Sol Odyssey makes).
 * @type {{ id: PresetId, name: string, mode: Mode, barColor: string, swatch: [string, string, string] }[]}
 */
export const PRESETS = [
  { id: 'atlas-night', name: 'Atlas · Night', mode: 'dark', barColor: '#0f161d', swatch: ['#0f161d', '#8dbde8', '#e7eff6'] },
  { id: 'atlas-day', name: 'Atlas · Day', mode: 'light', barColor: '#fafcfd', swatch: ['#fafcfd', '#1f5a8c', '#17242f'] },
  { id: 'solarized-dark', name: 'Solarized · Dark', mode: 'dark', barColor: '#002b36', swatch: ['#002b36', '#5caae1', '#c0cccc'] },
  { id: 'solarized-light', name: 'Solarized · Light', mode: 'light', barColor: '#fdf6e3', swatch: ['#fdf6e3', '#1c669b', '#37494d'] },
  { id: 'octagon', name: 'Monokai Pro · Octagon', mode: 'dark', barColor: '#1e1f2b', swatch: ['#1e1f2b', '#78c7e0', '#eaf2f1'] },
  { id: 'quiet-light', name: 'Quiet Light', mode: 'light', barColor: '#f5f5f5', swatch: ['#f5f5f5', '#2f63a8', '#333333'] },
  { id: 'spectrum', name: 'Monokai Pro · Spectrum', mode: 'dark', barColor: '#191919', swatch: ['#191919', '#5ad4e6', '#f7f1ff'] },
  { id: 'filter-sun', name: 'Monokai Pro · Sun', mode: 'light', barColor: '#faf4f2', swatch: ['#faf4f2', '#684fbb', '#29242a'] },
]

/** @type {PresetId} */
export const DEFAULT_PRESET = 'atlas-day'

/** Set once this browser has been moved to Atlas (below), so a later choice of Solarized stands. */
export const MOVED_KEY = 'wanderlist_atlas'

/** Holds the palette that "as the phone" last came to. While it equals the stored palette, the app follows
 *  the phone; anything else that writes a palette (the picker, the Cabinet) ends that by itself. */
export const WANDERLIST_AUTO = 'wanderlist_theme_auto'

const BY_ID = Object.fromEntries(PRESETS.map((p) => [p.id, p]))

/** Does the OS currently prefer dark? (false where matchMedia is unavailable.) */
// The matchMedia probe is the shared one now (R-015) — seven apps had written
// out the same seven lines. Re-exported so this module's API is unchanged.
export { systemPrefersDark }

/** Migrate a raw stored value (incl. the legacy 'light' | 'dark' prefs) to a PresetId. */
function normalizePreset(raw) {
  if (raw && raw in BY_ID) return raw
  if (raw === 'light') return 'atlas-day'
  if (raw === 'dark') return 'atlas-night'
  return systemPrefersDark() ? 'atlas-night' : 'atlas-day'
}

/** Look up a preset by id, falling back to the default. */
export function presetById(id) {
  return BY_ID[id] ?? BY_ID[DEFAULT_PRESET]
}

/** The resolved light/dark mode of a preset id (drives the header glyph + the guide's mode). */
export function modeOf(id) {
  return presetById(id).mode
}

/** The same palette's other half: PRESETS alternates dark and light, pair by pair. */
export function pairOf(id) {
  return PRESETS[PRESETS.findIndex((p) => p.id === presetById(id).id) ^ 1].id
}
const inMode = (id, mode) => (modeOf(id) === mode ? id : pairOf(id))

/** 'system', 'light' or 'dark': what the shared setting shows for this app. */
export function themeMode(explicit) {
  const s = storage(explicit)
  try {
    const id = s?.getItem(THEME_KEY)
    return !id || s.getItem(WANDERLIST_AUTO) === id ? 'system' : modeOf(loadPreset(explicit))
  } catch { return 'system' }
}

/** Set light, dark or as the phone, keeping the palette chosen: only its half changes. */
export function wanderlistTheme(mode, explicit) {
  const s = storage(explicit)
  const id = inMode(loadPreset(explicit), mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode)
  try {
    s?.setItem(THEME_KEY, id)
    if (mode === 'system') s?.setItem(WANDERLIST_AUTO, id)
    else s?.removeItem(WANDERLIST_AUTO)
  } catch { /* quota / private mode */ }
  return id
}

/** The next preset in the cycle (wraps). Each step flips light↔dark by construction. */
export function nextPreset(id) {
  const i = PRESETS.findIndex((p) => p.id === id)
  return PRESETS[(i + 1) % PRESETS.length].id
}

function storage(explicit) {
  if (explicit) return explicit
  try { if (typeof localStorage !== 'undefined') return localStorage } catch { /* locked down */ }
  return null
}

/**
 * Read the stored preset, migrating legacy prefs; with none, Atlas as the phone is, light or dark.
 *
 * Solarized was the default until 2026-12-22 and was written down on the first visit, so it can't be
 * told from a choice. It is moved to Atlas once, keeping light light and dark dark; the other four
 * were always picked and are left alone. wanderlist-react.html does the same before first paint.
 */
export function loadPreset(explicit) {
  try {
    const s = storage(explicit)
    const raw = s?.getItem(THEME_KEY)
    if (s && !s.getItem(MOVED_KEY)) {
      s.setItem(MOVED_KEY, '1')
      const moved = { 'solarized-dark': 'atlas-night', 'solarized-light': 'atlas-day' }[raw]
      if (moved) { s.setItem(THEME_KEY, moved); return moved }
    }
    const id = normalizePreset(raw)
    // Nothing chosen yet, or following the phone: this half or the other, as the phone is now.
    if (s && (!raw || s.getItem(WANDERLIST_AUTO) === raw)) {
      const now = inMode(id, systemPrefersDark() ? 'dark' : 'light')
      s.setItem(THEME_KEY, now)
      s.setItem(WANDERLIST_AUTO, now)
      return now
    }
    return id
  } catch {
    return DEFAULT_PRESET
  }
}

/** Persist the chosen preset. No-op if storage is unavailable. */
export function savePreset(id, explicit) {
  try { storage(explicit)?.setItem(THEME_KEY, id) } catch { /* quota / private mode */ }
}

/** Apply a preset to the document: the `data-theme` attribute (drives the palette) and the
 *  mobile browser-chrome `theme-color`. Safe to call where there's no DOM. */
export function applyPreset(id) {
  if (typeof document === 'undefined') return
  const preset = presetById(id)
  document.documentElement.setAttribute('data-theme', preset.id)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', preset.barColor)
}
