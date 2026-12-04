// Each app's tile colour comes from the `iconBg` it already carries in
// src/apps-registry.js, so there is no second palette to keep in step. Those
// values were picked one at a time over two years and range from a 0%-chroma
// grey (Daily Stoic) to neon cyan (Click Deck); used raw they make a grid of
// mismatched weights. Only the hue is kept, and saturation is clamped into a
// narrow band, so every plate gets the same lightness and similar weight while
// still reading as its own app. Lightness is set per theme in AppTile.module.css.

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

/** Inline custom properties for a plate (tile or detail sheet). */
export function hueStyle(iconBg) {
  const { h, s } = appHue(iconBg)
  return { '--app-h': h, '--app-s': s }
}
