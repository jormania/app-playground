// The painted parts of Yoru's sky: Fuji, the moon's face, the Milky Way, the
// and the air. sky.js says what is up there and where; this
// says what it looks like.
//
// Everything with texture is painted pixel by pixel ONCE into its own canvas and
// then only moved, which is what lets the scene have real detail and still cost
// less per frame than drawing it in gradients did. The painters rebuild only when
// their light changes, and the moon takes hours to do that.
//
// Two rules hold for all of it. It stays dim: this is looked at in a dark room.
// And there is one light, the moon: whatever faces it is lit, whatever turns away
// falls into starlight.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// ── Noise ───────────────────────────────────────────────────────────────────
// Seeded, so the mountain and the moon are the same ones every night.
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
// Value noise, 0..1. `px`/`py` make it repeat, for tiles that drift for ever.
export function noise(x, y, seed = 0, px = 0, py = 0) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const wx = (n) => (px ? ((n % px) + px) % px : n)
  const wy = (n) => (py ? ((n % py) + py) % py : n)
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  return lerp(
    lerp(hash(wx(xi), wy(yi), seed), hash(wx(xi + 1), wy(yi), seed), u),
    lerp(hash(wx(xi), wy(yi + 1), seed), hash(wx(xi + 1), wy(yi + 1), seed), u),
    v,
  )
}
export function fbm(x, y, octaves, seed = 0, px = 0, py = 0) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    const k = 2 ** o
    sum += amp * noise(x * k, y * k, seed + o * 17, px * k, py * k)
    norm += amp
    amp *= 0.5
  }
  return sum / norm
}

const makeCanvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
// Fill a canvas from `at(x, y, out)`, out = [r, g, b, a] with a in 0..1. Every
// channel is dithered by under one step: these are very dark, very long
// gradients, and on an OLED in a dark room 8 bits of them show as rings.
function paint(canvas, at) {
  const { width: W, height: H } = canvas
  const c = canvas.getContext('2d')
  if (!c?.createImageData) return canvas
  const img = c.createImageData(W, H)
  const d = img.data
  const px = [0, 0, 0, 0]
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i += 4) {
      px[3] = 0
      at(x, y, px)
      if (px[3] <= 0) continue
      const n = Math.random()
      d[i] = px[0] + n
      d[i + 1] = px[1] + n
      d[i + 2] = px[2] + n
      d[i + 3] = px[3] * 255 + Math.random()
    }
  }
  c.putImageData(img, 0, 0)
  return canvas
}

// Painted things are kept for the life of the page. The sky is torn down every
// time you peek at the session under it, and it must come back at once, not
// after a second of painting the same mountain again.
const kept = new Map()
const KEEP = 16
export const isPainted = (key) => kept.has(key)
export function painted(key, make) {
  let v = kept.get(key)
  if (v === undefined) v = make()
  kept.delete(key) // re-inserted, so the oldest unused is always the first out
  kept.set(key, v)
  if (kept.size > KEEP) kept.delete(kept.keys().next().value)
  return v
}

// ── The frame ───────────────────────────────────────────────────────────────
// Where the sky meets the ground, as a fraction of the height. Fuji stands in
// front of it and fills the foot of the screen, by itself: a lake with the
// mountain mirrored in it was tried and the owner did not want it.
export const HORIZON = 0.92

// ── The sky's own colour ────────────────────────────────────────────────────
// Indigo, darkest overhead and paler down where you look through more air. A
// bright moon lifts all of it: a full-moon sky is properly blue, a new-moon one
// is nearly black, which is also when the Milky Way comes out.
export function paintSky(w, h, dpr, moonlight) {
  const L = clamp01(moonlight)
  const top = [3 + 3 * L, 4 + 5 * L, 12 + 12 * L]
  const mid = [6 + 6 * L, 8 + 9 * L, 21 + 18 * L]
  const low = [16 + 9 * L, 20 + 13 * L, 40 + 22 * L]
  const H = h * dpr * HORIZON
  return paint(makeCanvas(w * dpr, h * dpr), (x, y, o) => {
    const t = Math.min(1, y / H)
    const a = t < 0.6 ? top : mid
    const b = t < 0.6 ? mid : low
    const k = t < 0.6 ? t / 0.6 : ((t - 0.6) / 0.4) ** 1.5
    for (let c = 0; c < 3; c++) o[c] = lerp(a[c], b[c], k)
    o[3] = 1
  })
}

// ── The Milky Way ───────────────────────────────────────────────────────────
// A river of light with a dark one running down it: the Great Rift, the dust
// between us and the middle of the galaxy, is what makes a photograph of it
// recognisable. Unresolved light only; the speckle stars that answer to a finger
// are still drawn one by one (sky.js, makeMilkyWay).
export function paintMilkyWay(w, h, angle) {
  const q = 0.5 // soft by nature, so half resolution loses nothing
  const cx = w * 0.5
  const cy = h * 0.36
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const W = Math.min(w, h)
  return paint(makeCanvas(w * q, h * q), (x, y, o) => {
    const ax = x / q - cx
    const ay = y / q - cy
    const along = (ax * dx + ay * dy) / W
    // the band wanders a little, as it does
    const across = (-ax * dy + ay * dx) / W + (fbm(along * 1.3 + 9, 2.5, 2, 5) - 0.5) * 0.16
    const wide = 0.15 + 0.05 * noise(along * 1.7 + 4, 7.5, 6)
    const band = Math.exp(-((across / wide) ** 2)) * Math.exp(-((along / 1.05) ** 2))
    if (band < 0.01) return
    const cloud = 0.35 + 0.95 * fbm(along * 4 + 3, across * 7 + 3, 4, 11) ** 1.3
    const dust = smooth(0.42, 0.7, fbm(along * 3.2 + 20, across * 9 + 20, 4, 23)) * Math.exp(-(((across - 0.01) / (wide * 0.5)) ** 2))
    const v = band * cloud * (1 - 0.85 * dust)
    const core = Math.exp(-((across / (wide * 0.55)) ** 2)) * Math.exp(-(((along - 0.25) / 0.5) ** 2))
    // cool at the edges, faintly warm where the galaxy is thickest
    o[0] = lerp(150, 226, core)
    o[1] = lerp(164, 196, core)
    o[2] = lerp(214, 190, core)
    o[3] = v * 0.24
  })
}

// ── Air ─────────────────────────────────────────────────────────────────────
// One seamless tile of thin cloud, used twice: as the cirrus that crosses the
// moon and as the mist lying along the foot of the mountain.
// `sheet` feathers it top and bottom, so the mist has no edge to give it away.
export function paintCloud(size = 256, sheet = false) {
  return paint(makeCanvas(size, size / 2), (x, y, o) => {
    const u = (x / size) * 4
    const v = (y / size) * 8
    const warp = fbm(u, v, 3, 41, 4, 4) * 1.4
    const n = fbm(u + warp, v, 5, 57, 4, 4)
    o[0] = 196
    o[1] = 204
    o[2] = 232
    o[3] = smooth(0.42, 0.82, n) * (sheet ? Math.sin((Math.PI * y) / (size / 2)) ** 2 : 1)
  })
}

// The high cloud that crosses the moon: cirrus, combed out into threads by the
// wind, with open sky between the bands. It has to be threads. Blurred, the same
// cloud was only a grey smudge beside the moon, and was taken for a fault.
export function paintCirrus(W = 1024, H = 384) {
  return paint(makeCanvas(W, H), (x, y, o) => {
    const u = (x / W) * 8
    const v = (y / H) * 6
    const sweep = v + (fbm(u, v, 2, 181, 8, 6) - 0.5) * 1.5
    const bank = smooth(0.46, 0.7, fbm(u * 0.5, sweep * 0.5, 3, 191, 4, 3))
    if (bank <= 0) return
    const threads = fbm(u * 1.5, sweep * 9, 4, 193, 12, 54)
    const fine = fbm(u * 4, sweep * 22, 2, 197, 32, 132)
    o[0] = 255
    o[1] = 255
    o[2] = 255
    o[3] = bank * smooth(0.36, 0.78, threads * 0.72 + fine * 0.28)
  })
}

// ── Mount Fuji ──────────────────────────────────────────────────────────────
// How far down the snow reaches, as a height up the mountain. Fuji is white in
// winter, keeps a cap into spring, is bare rock in high summer, and takes its
// first snow in the autumn.
export const SNOWLINE = { winter: 0.47, spring: 0.58, summer: 0.93, autumn: 0.75 }

export function makeFuji(w, h) {
  const cx = w * 0.5
  // Its foot is well below the screen. What fills the bottom of the frame is then
  // slope, with gullies and snow on it, and not the flat haze a far mountain
  // stands in, which on its own there looked like an empty strip.
  const baseY = h * 1.12
  const half = Math.max(w * 1.7, h * 0.5)
  const height = Math.min(h * 0.54, half * 0.66)
  const uTop = 0.9 // the summit is a crater rim, not a point
  const P = 1.34 // steep at the top, flaring at the foot
  const HOEI_U = 0.4 // the 1707 crater swells the right flank, and only that one
  const hoei = (u) => Math.exp(-((u - HOEI_U) ** 2) / 0.014)
  const widthAt = (u, side) => {
    const c = half * Math.pow(1 - u, P)
    return side > 0 ? c * (1 + 0.075 * hoei(u)) : c * (1 + 0.02 * Math.sin(u * 9))
  }
  return { cx, baseY, half, height, uTop, widthAt, peakY: baseY - height * uTop, w, h }
}

// Paint it for tonight's light. `light` is {xFrac, altitude, light}: where the
// moon is across the frame, how high it really is, and how much it has to give.
//
// The surface is a cone with radial gullies, and it is the gullies that do the
// work: snow lies further down inside them, and each one has a side that faces
// the moon and a side that doesn't, so as the moon crosses the sky the whole
// texture of the mountain turns over with it. The frame faces south, so a moon
// at the middle of its arc is BEHIND Fuji, and edges it.
export function paintFuji(fuji, dpr, light, season = 'winter') {
  const { cx, baseY, half, height, uTop, widthAt, w } = fuji
  const L = clamp01(light?.light ?? 1)
  const hdir = Math.max(-1, Math.min(1, ((light?.xFrac ?? 0.72) - 0.5) / 0.26))
  const elev = ((light?.altitude ?? 25) * Math.PI) / 180
  const lx = Math.cos(elev) * hdir
  const ly = Math.max(0, Math.sin(elev))
  const lz = -Math.cos(elev) * Math.sqrt(Math.max(0, 1 - hdir * hdir))
  const line = SNOWLINE[season] ?? SNOWLINE.winter

  const pad = 2
  const canvas = makeCanvas(w * dpr, (height + pad) * dpr)
  const top = baseY - height - pad
  // The gullies run downhill, so the noise is stretched along u, and they wander
  // and fork on the way: dead straight ones fanning from a point make a tent.
  // Few and shallow at the summit, deepest at mid-slope, lost in the forest below.
  const relief = (phi, u) => {
    const bend = (noise(phi * 3 + 20, u * 5 + 2, 61) - 0.5) * 0.13 + (noise(phi * 9 + 20, u * 14, 67) - 0.5) * 0.055
    const p = phi + bend
    return (
      0.5 * noise(p * 4.5 + 40, u * 2.2 + 3, 71) +
      0.3 * noise(p * 11 + 40, u * 4.6 + 9, 73) +
      0.2 * noise(p * 27 + 60, u * 9, 79) +
      0.1 * noise(p * 58 + 60, u * 26, 81)
    )
  }

  paint(canvas, (X, Y, o) => {
    const x = X / dpr
    const u = (baseY - (Y / dpr + top)) / height
    // a rim that is a little higher at its ends, with the crater's dip between
    const across = (x - cx) / (half * Math.pow(1 - uTop, 1.34))
    const rim = uTop + 0.02 * noise(x * 0.22 + 7, 1.5, 83) + 0.008 * noise(x * 0.9, 3.5, 84) - 0.022 * Math.exp(-(((across - 0.1) / 0.5) ** 2))
    if (u >= rim || u < 0) return
    const side = x >= cx ? 1 : -1
    const wide = widthAt(u, side) * (1 + 0.012 * (noise(u * 38, side + 5, 89) - 0.5))
    const n = ((x - cx) * side) / wide
    if (n >= 1) return
    const edge = clamp01((wide - Math.abs(x - cx)) * dpr) * clamp01((rim - u) * height * dpr)

    const phi = Math.asin(n) * side
    const e = 0.012
    // Right at the outline the surface turns away so fast that the gullies fall
    // between pixels, and came out as a zip running down both slopes.
    const seen = smooth(1, 0.86, n)
    const r0 = lerp(0.55, relief(phi, u), seen)
    const slope = (relief(phi + e, u) - relief(phi - e, u)) / (2 * e)
    // the surface normal, leaned over by the gully it is in
    const cut = smooth(1, 0.72, u) * smooth(0.02, 0.3, u)
    const lean = Math.atan(slope * (0.1 + 0.3 * cut) * seen)
    const p = phi - lean
    const T = Math.atan2(height, half * 1.34 * Math.pow(1 - u, 0.34)) // steepness here
    const st = Math.sin(T)
    const ct = Math.cos(T)
    const facing = Math.max(0, Math.sin(p) * st * lx + ct * ly * Math.cos(lean) + Math.cos(p) * st * lz)
    // a backlit edge, when the moon stands behind
    const back = Math.max(0, -lz) * ly * smooth(0.55, 1, n) * 0.4
    // starlight, then moonlight. The first never goes away.
    const shade = 0.11 + 0.17 * ct * (0.5 + 1.0 * r0) + (facing * 1.05 + back) * L

    // snow: whole above the line, in the gullies below it, thinning as it goes
    const gully = 0.55 - r0 // > 0 in a hollow
    const deep = u - line + gully * 0.5 + (noise(phi * 23 + 11, u * 21, 97) - 0.5) * 0.07 * seen
    const snow = smooth(-0.02, 0.07, deep) * (1 - 0.18 * seen * noise(phi * 60 + 9, u * 40, 101))
    const s = clamp01(shade)
    o[0] = lerp(lerp(11, 46, s), lerp(30, 158, s), snow)
    o[1] = lerp(lerp(12, 48, s), lerp(35, 164, s), snow)
    o[2] = lerp(lerp(24, 72, s), lerp(62, 198, s), snow)
    // the air in front of it: the foot of a far mountain goes the sky's colour
    const haze = 0.7 * Math.pow(1 - u, 2.6)
    o[0] = lerp(o[0], 19 + 9 * L, haze)
    o[1] = lerp(o[1], 24 + 13 * L, haze)
    o[2] = lerp(o[2], 46 + 22 * L, haze)
    // and it darkens into the ground, which is what gives it weight
    const ground = 1 - 0.5 * smooth(0.42, 0.16, u)
    o[0] *= ground
    o[1] *= ground
    o[2] *= ground
    o[3] = edge
  })
  return { canvas, x: 0, y: top, w, h: height + pad }
}

// ── The moon's face ─────────────────────────────────────────────────────────
// The real near-side seas, north up, disc-normalised [x, y, rx, ry, turn, dark].
// Overlapping on purpose: Imbrium runs into Procellarum up there too.
const MARIA = [
  [-0.6, -0.04, 0.3, 0.46, -0.18, 0.8], // Oceanus Procellarum
  [-0.33, -0.4, 0.31, 0.27, 0.2, 1], // Mare Imbrium
  [-0.1, -0.75, 0.42, 0.07, 0.1, 0.55], // Mare Frigoris
  [-0.02, -0.12, 0.13, 0.09, 0, 0.6], // Mare Vaporum
  [0.2, -0.37, 0.2, 0.18, 0, 1], // Mare Serenitatis
  [0.36, -0.1, 0.24, 0.2, 0.35, 1.05], // Mare Tranquillitatis
  [0.71, -0.3, 0.1, 0.13, 0.1, 1], // Mare Crisium
  [0.61, 0.09, 0.13, 0.22, -0.15, 0.85], // Mare Fecunditatis
  [0.44, 0.24, 0.11, 0.11, 0, 0.8], // Mare Nectaris
  [-0.24, 0.32, 0.24, 0.17, 0.15, 0.8], // Mare Nubium
  [-0.5, 0.4, 0.12, 0.12, 0, 0.9], // Mare Humorum
]
const TYCHO = [-0.12, 0.67]

// `phase` 0 new → 0.5 full → 1, `warm` 0 high and cold → 1 on the horizon. Lit
// edge to the RIGHT when waxing; the caller turns it to where it really points.
export function paintMoon(R, phase, warm) {
  const S = Math.ceil(R * 2) + 2
  // Relief: a few hundred craters pressed into a height map, most of them small.
  // Invisible at full, when the sun is behind you and nothing throws a shadow;
  // all along the terminator on any other night, which is where a moon looks real.
  const relief = new Float32Array(S * S)
  for (let i = 0; i < 520; i++) {
    const a = hash(i, 1, 131) * Math.PI * 2
    const d = Math.sqrt(hash(i, 2, 131)) * 0.97
    const cx = S / 2 + Math.cos(a) * d * R
    const cy = S / 2 + Math.sin(a) * d * R
    const cr = R * (0.009 + 0.07 * hash(i, 3, 131) ** 5)
    const reach = Math.ceil(cr * 1.7)
    for (let y = Math.max(0, (cy - reach) | 0); y <= Math.min(S - 1, cy + reach); y++) {
      for (let x = Math.max(0, (cx - reach) | 0); x <= Math.min(S - 1, cx + reach); x++) {
        const q = Math.hypot(x - cx, y - cy) / cr
        if (q > 1.7) continue
        // a bowl with a raised lip
        relief[y * S + x] += cr * (q < 1 ? 0.17 * (q * q - 0.72) : 0.048 * (1 - (q - 1) / 0.7) ** 2)
      }
    }
  }
  const ang = phase * Math.PI * 2
  const sx = Math.sin(ang)
  const sz = -Math.cos(ang)
  const full = (1 - Math.cos(ang)) / 2
  const cool = [214, 217, 238]
  const amber = [238, 186, 140]
  const lit = cool.map((c, i) => lerp(c, amber[i], warm))

  return paint(makeCanvas(S, S), (X, Y, o) => {
    const x = (X + 0.5 - S / 2) / R
    const y = (Y + 0.5 - S / 2) / R
    const rr = x * x + y * y
    if (rr >= 1.02) return
    const z = Math.sqrt(Math.max(0, 1 - rr))
    const i = Y * S + X
    const gx = (relief[Math.min(i + 1, S * S - 1)] - relief[Math.max(i - 1, 0)]) / 2
    const rough = (fbm(x * 9 + 30, y * 9 + 30, 3, 137) - 0.5) * 0.12

    // seas, with ragged edges
    const wx = x + (fbm(x * 4 + 10, y * 4 + 10, 5, 139) - 0.5) * 0.17
    const wy = y + (fbm(x * 4 + 50, y * 4 + 50, 5, 149) - 0.5) * 0.17
    let land = 1
    for (const [mx, my, a, b, turn, dark] of MARIA) {
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      const ex = ((wx - mx) * c + (wy - my) * s) / a
      const ey = (-(wx - mx) * s + (wy - my) * c) / b
      land *= 1 - 0.8 * Math.min(1, dark) * (1 - smooth(0.35, 1.25, Math.sqrt(ex * ex + ey * ey)))
    }
    const sea = Math.min(1, (1 - land) * 1.15)
    let albedo = 1 - (0.42 + 0.1 * (fbm(x * 7 + 70, y * 7 + 70, 4, 150) - 0.5)) * sea + (fbm(x * 11 + 5, y * 11 + 5, 4, 151) - 0.5) * 0.17
    // Tycho's rays, only there when the sun is behind you
    const tx = x - TYCHO[0]
    const ty = y - TYCHO[1]
    const td = Math.hypot(tx, ty)
    const ray = noise(Math.atan2(ty, tx) * 3.4 + 12, 3.5, 157) ** 3 * Math.exp(-td * 1.7) * 0.24 + 0.14 * Math.exp(-((td / 0.055) ** 2))
    albedo += ray * full ** 3

    // Moon dust throws light straight back, so a full moon is a flat coin and not
    // a shaded ball (Lommel–Seeliger). Lambert here is what makes drawn moons
    // look like billiard balls.
    const mu0 = (x - gx - rough) * sx + z * sz
    const day = mu0 > 0 ? (2 * mu0) / (mu0 + z + 0.12) : 0
    const v = clamp01(day * 0.92) * albedo
    // earthshine, strongest on a thin crescent, when Earth is nearly full up there
    const dusk = (0.1 + 0.12 * (1 - full)) * albedo
    o[0] = Math.min(255, lit[0] * v + 150 * dusk)
    o[1] = Math.min(255, lit[1] * v + 168 * dusk)
    o[2] = Math.min(255, lit[2] * v + 226 * dusk)
    o[3] = clamp01((1 - Math.sqrt(rr)) * R + 0.5)
  })
}
