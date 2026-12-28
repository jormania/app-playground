/**
 * The room is lit by the record. A cover gives two hues, and the whole app takes its light from them:
 * the glow behind the page, the meters, the bar an album has on the first screen. Only hue and strength
 * are taken; how light or dark a thing is belongs to the palette, so that what is read stays readable
 * whatever is on the turntable.
 */
export interface Light {
  /** Two hues, in OKLCH degrees, and how strong each is (0 is grey). */
  h: number; c: number; h2: number; c2: number
}
export const DARKNESS: Light = { h: 260, c: 0.012, h2: 260, c2: 0.008 }

/** To OKLCH, whose lightness is the eye's: two hues of one lightness look equally light. */
export function oklch(r: number, g: number, b: number): [l: number, c: number, h: number] {
  const lin = (n: number) => { const x = n / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360]
}
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** Orange says "this needs you" (palette.css), so no record may light the room in it: it leans to rose or to gold. */
export const notOrange = (h: number) => (h > 14 && h < 72 ? (h < 36 ? 10 : 80) : h)

const BINS = 36
/** From a small picture's pixels, four bytes each. */
export function lightFrom(px: ArrayLike<number>): Light {
  const weight = new Float64Array(BINS)
  const chroma = new Float64Array(BINS)
  let all = 0
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    all += 1
    const [l, c, h] = oklch(px[i], px[i + 1], px[i + 2])
    // Near black and near white have a hue on paper only.
    if (c < 0.025 || l < 0.12 || l > 0.97) continue
    const b = Math.floor(h / (360 / BINS)) % BINS
    weight[b] += c; chroma[b] += c * c
  }
  if (!all) return DARKNESS
  // A bin and its neighbours are one colour to the eye.
  const at = (b: number) => (b + BINS) % BINS
  const score = Array.from(weight, (w, b) => w + 0.6 * (weight[at(b - 1)] + weight[at(b + 1)]))
  const best = (not?: number) => score.reduce((m, s, b) => ((not === undefined || apart(b * 10, not * 10) >= 50) && (m < 0 || s > score[m]) ? b : m), -1)
  const first = best()
  const share = score[first] / all
  if (share < 0.0025) return DARKNESS
  const strength = (b: number) => (weight[b] ? Math.min(0.17, 0.05 + 0.75 * (chroma[b] / weight[b]) * Math.min(1, (score[b] / all) * 30)) : 0)
  const second = best(first)
  const both = second >= 0 && score[second] > score[first] * 0.16
  const hue = (b: number) => notOrange(b * (360 / BINS) + 180 / BINS)
  const [h, c] = [hue(first), strength(first)]
  return both ? { h, c, h2: hue(second), c2: strength(second) } : { h, c, h2: notOrange((h + 28) % 360), c2: c * 0.7 }
}
const pixel = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** From the two inks of a sleeve the app drew itself. */
export const lightOfInks = (a: string, b: string): Light => lightFrom([...Array.from({ length: 6 }, () => [...pixel(a), 255]), ...Array.from({ length: 3 }, () => [...pixel(b), 255])].flat())
