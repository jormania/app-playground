import { getMoonIllumination, getMoonPosition, getPosition as getSunPosition } from 'suncalc'
import { nightKey } from './night'

// Real lunar data for Yoru's "Go dark" sky. The moon's PHASE is the same the
// world over at a given instant; its POSITION (whether it's up, and where) is
// location-based, so we use coordinates when the user grants them.

// { fraction: illuminated 0..1, phase: 0=new .5=full 1=new } — always available.
export function moonPhase(date = new Date()) {
  const m = getMoonIllumination(date)
  return { fraction: m.fraction, phase: m.phase }
}

// The familiar eight-name phase, from the same 0..1 value moonPhase returns.
const PHASE_NAMES = [
  [0.02, 'new moon'],
  [0.24, 'waxing crescent'],
  [0.26, 'first quarter'],
  [0.48, 'waxing gibbous'],
  [0.52, 'full moon'],
  [0.74, 'waning gibbous'],
  [0.76, 'last quarter'],
  [0.98, 'waning crescent'],
  [1.01, 'new moon'], // catches the top of the range (phase can land exactly at 1)
]
export function moonPhaseName(phase) {
  for (const [upTo, name] of PHASE_NAMES) if (phase < upTo) return name
  return 'new moon'
}

// { altitude (deg, >0 = above horizon), azimuth (deg) } or null without coords.
// NOTE: this installed suncalc (2.x) returns both already in DEGREES — its own
// source converts internally (`/ rad`, where `rad = PI/180`) before returning.
// That's a change from the classic 1.x API (radians), which is what the rest of
// this file used to assume; treating degrees as radians made every downstream
// calculation (the altitude threshold, and worse, azimuth fed straight into
// Math.sin/cos) come out essentially arbitrary. Guarded for non-finite values.
export function moonPosition(date, coords) {
  if (!coords || typeof coords.lat !== 'number' || typeof coords.lon !== 'number') return null
  try {
    const p = getMoonPosition(date, coords.lat, coords.lon)
    if (!Number.isFinite(p.altitude) || !Number.isFinite(p.azimuth)) return null
    return { altitude: p.altitude, azimuth: p.azimuth }
  } catch {
    return null
  }
}

// Which way the moon's lit edge actually points tonight, in radians,
// counter-clockwise-positive from straight up (the zenith) — matching the
// facing-south, altitude-is-up framing of azToX/altToY.
//
// A real crescent does not sit bolt upright with its horns pinned left or
// right; it leans, because the bright limb always points at the sun, and it
// keeps turning through the night as the moon rides its arc — a crescent that
// hangs like a bowl low in the west stands up on its end by the time it sets.
// suncalc gives the two pieces: `angle`, the bright limb's position angle from
// the moon's north point, and `parallacticAngle`, how much the whole disc is
// rotated in a horizon (alt-az) view like this one. Their difference is the
// angle from the zenith. Both are DEGREES here (see moonPosition's note).
//
// Null without a location: the parallactic angle needs one, and an upright
// default moon is a better answer than a confidently wrong tilt.
export function moonBrightLimb(date, coords) {
  if (!coords || typeof coords.lat !== 'number' || typeof coords.lon !== 'number') return null
  try {
    const ill = getMoonIllumination(date)
    const pos = getMoonPosition(date, coords.lat, coords.lon)
    if (!Number.isFinite(ill.angle) || !Number.isFinite(pos.parallacticAngle)) return null
    return ((ill.angle - pos.parallacticAngle) * Math.PI) / 180
  } catch {
    return null
  }
}

// Where to place the moon on screen (fractions 0..1, y measured from the top),
// plus how present it is. With a location we honour the real altitude/azimuth:
// a high moon rides higher and brighter; a moon below the horizon sits low and
// dim. Without a location we place a gentle moon up on the right.
//
// Margins are deliberately generous on every side — well clear of the left,
// right, top AND bottom edges (the halo alone reaches ~2.6× the moon's own
// radius, so a tight clamp would let it clip the frame; a phone's notch/status
// bar also lives up top). The moon should always read as floating IN the sky,
// never touching its border.
const MARGIN_X = 0.24
const MARGIN_TOP = 0.28
const MARGIN_BOTTOM = 0.2

// Shared screen-mapping, used by BOTH the moon disc and its arc so the two can
// never disagree: altitude → vertical position (horizon rests low, ~60°+ rides
// near the top), and a rise→set fraction → horizontal position.
const ARC_Y_LOW = 1 - MARGIN_BOTTOM // low enough to rise and set behind the mountain's flank
const ARC_Y_HIGH = MARGIN_TOP
// By the sine, the way a dome is seen from inside: a real curve all the way to the
// zenith. It used to run straight up to 60° and stop, which cut a flat roof across
// the path of every high winter moon.
const altToY = (altDeg) =>
  ARC_Y_LOW - (ARC_Y_LOW - ARC_Y_HIGH) * Math.sin((Math.min(90, Math.max(0, altDeg)) * Math.PI) / 180)
const arcXAt = (t) => MARGIN_X + (1 - 2 * MARGIN_X) * t // t: 0 = rise (left), 1 = set (right)

// Azimuth → screen x. The whole frame is a view FACING SOUTH — the framing the
// arc above already commits to, since it runs rise (east) on the left to set
// (west) on the right, exactly like the sky-path diagram it's drawn from. So:
// east (90°) → left, south (180°) → centre, west (270°) → right.
//
// NOTE, in the same vein as moonPosition's degrees/radians note below: this
// installed suncalc (2.x) measures azimuth NORTH-based clockwise (0 = N, 90 =
// E, 180 = S, 270 = W). Classic 1.x measured it from the SOUTH, + toward the
// west — and under that convention `0.5 + 0.42 * sin(az)`, which is what this
// file used to do, put west on the right correctly. Handed a north-based
// azimuth the very same expression mirrors the sky east-for-west: dusk glowed
// on the LEFT while the moon set to the right, contradicting its own arc. The
// sign is flipped here, once, for everything that maps an azimuth.
const azToX = (azDeg) =>
  Math.min(1 - MARGIN_X, Math.max(MARGIN_X, 0.5 - 0.42 * Math.sin((azDeg * Math.PI) / 180)))

// Fallback moon placement, used when there's no arc to sit on: no location at
// all (a gentle decorative moon, up on the right), or the moon below the
// horizon (presence 0 — genuinely not up, so not drawn). When the moon IS up
// and we have its arc, moonOnArc places it instead, exactly on the path.
export function moonPlacement(pos) {
  const clampX = (x) => Math.min(1 - MARGIN_X, Math.max(MARGIN_X, x))
  if (!pos) return { x: clampX(0.72), y: 0.34, presence: 0.85 } // clear of the mountain
  const x = azToX(pos.azimuth)
  if (pos.altitude <= 0) return { x, y: 1 - MARGIN_BOTTOM, presence: 0 }
  return { x, y: altToY(pos.altitude), presence: 0.7 + 0.3 * Math.min(1, pos.altitude / 60) }
}

// Altitude/azimuth → screen (fractions 0..1) — the shared mapping, exported so
// that anything else real we hang in this sky (a meteor shower's radiant, say)
// lands exactly where the same altitude and azimuth would put the sun's glow.
//
// Note the one deliberate exception: the MOON takes its x from its rise→set
// arc rather than from azToX, for the folding reason set out at moonArc below.
// So the moon is placed on a time sweep while the twilight and the radiants are
// placed by azimuth. Both are honest about altitude and both agree on which
// side of the sky is which; they just parametrise the horizontal differently.
export function skyToScreen(pos) {
  if (!pos) return null
  return { x: azToX(pos.azimuth), y: altToY(pos.altitude) }
}

// ── Twilight horizon ──────────────────────────────────────────────────────
// A faint warm wash low on the sky, tracking the REAL sun — present only
// while it's near the horizon (dusk or dawn twilight), peaking right at
// sunset/sunrise and gone by full daylight above or true astronomical night
// below. Most sessions start well after twilight has faded, so on most
// nights this simply never appears — an honest touch, not a fixed effect.
const TWILIGHT_FADE_ABOVE = 3 // sun altitude (deg) above the horizon where the glow is gone (daylight)
const TWILIGHT_FADE_BELOW = 12 // sun altitude below the horizon where the glow is gone (twilight over)

export function twilight(date, coords) {
  if (!coords) return null
  const pos = getSunPosition(date, coords.lat, coords.lon)
  // Like moonPosition (see its own note above): this installed suncalc
  // returns both altitude and azimuth already in DEGREES, not radians.
  if (!pos || !Number.isFinite(pos.altitude) || !Number.isFinite(pos.azimuth)) return null
  const intensity =
    pos.altitude >= 0
      ? Math.max(0, 1 - pos.altitude / TWILIGHT_FADE_ABOVE)
      : Math.max(0, 1 - -pos.altitude / TWILIGHT_FADE_BELOW)
  if (intensity <= 0) return null
  return { intensity, x: azToX(pos.azimuth) }
}

// ── The air itself ───────────────────────────────────────────────────────
// (The sky's own colour, darkest overhead and paler low down, is scenery.js's.)
// The thick air near the horizon absorbs — which is why stars visibly fade out as they sink
// rather than staying sharp all the way down to the ground. `y` is normalised
// (0 = top of frame, 1 = bottom); returns a brightness multiplier.
export function extinction(y) {
  if (y < 0.55) return 1
  return 1 - 0.7 * Math.min(1, (y - 0.55) / 0.35) // down to a third at the horizon
}

// The last (or first) of the day along the horizon: amber where the sun went,
// through rose into violet above it, and the mountain dark against it. Behind
// everything else, so the stars and the moon sit on top of it undimmed.
export function drawTwilight(ctx, tw, w, h) {
  if (!tw) return
  const k = tw.intensity
  const y = h * 0.92
  ctx.save()
  const band = ctx.createLinearGradient(0, y, 0, y - h * 0.5)
  band.addColorStop(0, `rgba(196,104,92,${0.34 * k})`)
  band.addColorStop(0.3, `rgba(150,82,116,${0.24 * k})`)
  band.addColorStop(0.65, `rgba(82,64,130,${0.12 * k})`)
  band.addColorStop(1, 'rgba(60,56,120,0)')
  ctx.fillStyle = band
  ctx.fillRect(-w, y - h * 0.5, w * 3, h * 0.5)
  const sun = ctx.createRadialGradient(tw.x * w, y, 0, tw.x * w, y, w * 0.8)
  sun.addColorStop(0, `rgba(255,164,96,${0.42 * k})`)
  sun.addColorStop(0.4, `rgba(236,122,86,${0.17 * k})`)
  sun.addColorStop(1, 'rgba(224,110,90,0)')
  ctx.fillStyle = sun
  ctx.fillRect(-w, 0, w * 3, y)
  ctx.restore()
}

// ── Moon arc — the moon's path across tonight's sky ──────────────────────
// The dotted dome from the familiar sky-path diagram: the moon's whole
// above-horizon journey, rise to set, traced as a faint arc it travels along.
//
// Parametrised by TIME — evenly from rise (left) to set (right), the vertical
// following real altitude — NOT by azimuth. Azimuth is the "true" horizontal
// angle, but mapping it to an x fold backs on itself whenever the moon passes
// more than 90° from due south, pinning at a screen edge while it climbs — the
// vertical double-back an earlier version showed. A steady rise→set sweep is
// always a clean dome, matches how these diagrams are drawn, and (sharing
// altToY/arcXAt with moonPlacement) lets the moon disc sit exactly on it.
const ARC_SCAN_STEP_MIN = 10
const ARC_SCAN_SPAN_HOURS = 17 // each side of now — longer than a full up-period, so both
// the rise and set crossings are in range wherever "now" falls within it (a long summer
// moon can be up ~16h; beyond the window the arc simply ends at the window edge)
const ARC_POINTS = 88

// Resolve the moon's current (or, if it's down, nearest) above-horizon window
// and trace it. Returns { points: [{x,y}], riseAt, setAt } with absolute ms
// timestamps (so moonOnArc can place the disc on it later), or null when
// there's no location or no resolvable window.
export function moonArc(date, coords) {
  if (!coords) return null
  const t0 = date.getTime()
  const stepMs = ARC_SCAN_STEP_MIN * 60 * 1000
  const half = Math.round((ARC_SCAN_SPAN_HOURS * 60) / ARC_SCAN_STEP_MIN)
  const offsetAt = (i) => (i - half) * stepMs // sample index → ms offset from now

  // Sample altitude across a wide window centred on now.
  const alt = []
  for (let i = 0; i <= 2 * half; i++) {
    const pos = moonPosition(new Date(t0 + offsetAt(i)), coords)
    alt.push(pos ? pos.altitude : null)
  }
  const nowIdx = half

  // Collect every contiguous above-horizon run, then pick the one nearest now
  // (the one containing it when the moon is up; otherwise the closest, so a
  // moon just below the horizon still previews the arc it's about to rise into
  // or has just set out of).
  const runs = []
  for (let i = 0, start = -1; i <= alt.length; i++) {
    const up = i < alt.length && alt[i] != null && alt[i] > 0
    if (up && start < 0) start = i
    else if (!up && start >= 0) {
      runs.push([start, i - 1])
      start = -1
    }
  }
  if (!runs.length) return null
  let best = null
  let bestDist = Infinity
  for (const r of runs) {
    const d = nowIdx < r[0] ? r[0] - nowIdx : nowIdx > r[1] ? nowIdx - r[1] : 0
    if (d < bestDist) {
      bestDist = d
      best = r
      if (d === 0) break
    }
  }

  // Refine the rise/set instants to the true horizon crossing rather than
  // snapping to the nearest 10-minute scan tick, so the arc ends at the ground.
  const riseMs = zeroCrossMs(alt, best[0], -1, offsetAt)
  const setMs = zeroCrossMs(alt, best[1], 1, offsetAt)
  if (!(setMs > riseMs)) return null

  const points = []
  for (let k = 0; k < ARC_POINTS; k++) {
    const t = k / (ARC_POINTS - 1)
    const pos = moonPosition(new Date(t0 + riseMs + (setMs - riseMs) * t), coords)
    points.push({ x: arcXAt(t), y: altToY(pos ? pos.altitude : 0) })
  }
  return { points, riseAt: t0 + riseMs, setAt: t0 + setMs }
}

// Linear-interpolated ms offset where altitude crosses zero, between an
// above-horizon sample i and its neighbour in direction dir (below the horizon,
// or off the window edge — then falls back to i's own offset, no refinement).
function zeroCrossMs(alt, i, dir, offsetAt) {
  const a = alt[i]
  const b = alt[i + dir]
  if (a == null || b == null || b > 0) return offsetAt(i)
  return offsetAt(i) + (offsetAt(i + dir) - offsetAt(i)) * (a / (a - b)) // a>0, b<=0
}

// The moon's screen position right now, sitting ON its cached arc: now → t →
// x, real altitude → y and presence. Keeps the disc and the path from ever
// disagreeing. Returns { x, y, presence } or null when the moon is below the
// horizon (outside the arc's window) — the caller then falls back to
// moonPlacement (an invisible below-horizon moon, or the no-location one).
export function moonOnArc(date, coords, arc) {
  if (!arc) return null
  const now = date.getTime()
  if (now < arc.riseAt || now > arc.setAt) return null
  const pos = moonPosition(date, coords)
  if (!pos || pos.altitude <= 0) return null
  const t = (now - arc.riseAt) / (arc.setAt - arc.riseAt)
  return { x: arcXAt(t), y: altToY(pos.altitude), presence: 0.7 + 0.3 * Math.min(1, pos.altitude / 60) }
}

// A faint, finely-dotted arc — present but never competing with the moon or
// stars — fading softly into the horizon at both ends.
const ARC_PEAK_ALPHA = 0.15
const ARC_DOT_R = 0.8
const ARC_FADE = 0.12 // fraction of the arc each end fades over
// Drawn before the moon, and simply passes behind it — which is what it does in
// the sky, and in every sky-path diagram this is drawn from. (This used to have
// to cut its own dots out from under the moon's disc, because the moon was drawn
// half-transparent and the path showed straight through its face as a dashed
// line. The moon is opaque now — see drawMoon — so it occludes this by itself.)
export function drawMoonArc(ctx, arc, w, h) {
  if (!arc) return
  const pts = arc.points
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const edge = Math.min(i, n - 1 - i) / (n * ARC_FADE)
    const alpha = ARC_PEAK_ALPHA * Math.min(1, edge)
    if (alpha <= 0.004) continue
    ctx.fillStyle = `rgba(200,199,226,${alpha})`
    ctx.beginPath()
    ctx.arc(pts[i].x * w, pts[i].y * h, ARC_DOT_R, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ── Real star colours & sizes ────────────────────────────────────────────
// Real stars span the blackbody range (spectral classes O through M) — hot
// blue-white through to cool orange-red — and true brightness follows a
// steep curve: most stars are faint pinpricks, a rare few stand out. Shared
// by the ordinary star field and the Milky Way's speckle texture, so the
// whole sky reads as one consistent population, not two different palettes.
const STAR_PALETTE = [
  { c: [170, 191, 255], w: 0.06 }, // O/B — blue-white, rare
  { c: [202, 215, 255], w: 0.16 }, // A — white with a cool cast
  { c: [244, 246, 255], w: 0.3 }, // F — near white
  { c: [255, 244, 234], w: 0.28 }, // G — warm white (Sun-like)
  { c: [255, 214, 170], w: 0.14 }, // K — pale orange
  { c: [255, 181, 128], w: 0.06 }, // M — orange-red, rare
]
export function starColor() {
  const r = Math.random()
  let acc = 0
  for (const s of STAR_PALETTE) {
    acc += s.w
    if (r <= acc) return s.c
  }
  return STAR_PALETTE[STAR_PALETTE.length - 1].c
}
export function starSize() {
  return 0.3 + Math.random() ** 3.2 * 1.7 // steep falloff — bright/big ones are rare
}

// ── Milky Way ────────────────────────────────────────────────────────────
// The sky's main "space filler": a wispy band arching across a large diagonal
// span of the frame — a fixed, sensible angle and position (only lightly
// randomised) so it always reads as one real arc crossing the whole sky,
// never as a patch floating in the middle. Two layers: the unresolved glow with
// its dark lanes is painted once (scenery.js, paintMilkyWay); this is the scatter
// of countless tiny, realistically coloured stars inside it, drawn one by one so
// that a finger can stir them.
export function makeMilkyWay(w, h) {
  const angle = -1.15 + (Math.random() - 0.5) * 0.1 // a steep, consistent diagonal
  const cx = w * 0.5
  const cy = h * 0.36
  const length = Math.max(w, h) * 2.05 // runs off both edges — a real arc, not a patch
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)

  const speckles = []
  const N = 320
  for (let i = 0; i < N; i++) {
    const t = (Math.random() - 0.5) * length
    const core = Math.exp(-((t / (length * 0.34)) ** 2))
    if (Math.random() > core * 0.85 + 0.05) continue
    const perp = (Math.random() - 0.5) * Math.min(w, h) * 0.16 * (0.35 + core)
    const x = cx + dx * t - dy * perp
    const y = cy + dy * t + dx * perp
    const [cr, cg, cb] = starColor()
    speckles.push([x, y, starSize() * 0.65, (0.035 + Math.random() * 0.065) * (0.4 + core), `${cr},${cg},${cb}`])
  }

  return { angle, speckles }
}

// `field` is the optional touch field (see NightSky): the band's speckle stars
// answer to a finger exactly as the ordinary star field does, so stirring the
// sky stirs ALL of it and the Milky Way doesn't sit there conspicuously frozen
// while everything around it moves.
//
// `zoom` cancels the view transform out of the speckle radii — see the note on
// the star field in NightSky: magnifying the sky spreads stars apart but must
// not fatten them, because they have no disc to magnify.
export function drawMilkyWay(ctx, mw, h, field = null, zoom = 1) {
  const { speckles } = mw

  for (const [x, y, r, alpha, color] of speckles) {
    const t = field ? field.sample(x, y) : null
    const px = t ? x + t.ox : x
    const py = t ? y + t.oy : y
    const a = alpha * extinction(py / h) * (t ? 1 + t.bump * 3.4 : 1)
    if (a <= 0.002) continue
    ctx.globalAlpha = Math.min(1, a)
    ctx.fillStyle = `rgb(${color})`
    ctx.beginPath()
    ctx.arc(px, py, (r * (t ? 1 + t.bump * 0.55 : 1)) / zoom, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

// ── Telling you where the moon is ────────────────────────────────────────
// A quiet line of plain language, for the top bar. Yoru only ever draws the sky
// in "go dark", so in the other two modes there is otherwise nothing at all to
// say whether there's a moon out — and knowing that is half of why you'd look up.

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
const compass = (azDeg) => COMPASS[Math.round((((azDeg % 360) + 360) % 360) / 45) % 8]
const heightWord = (altDeg) => (altDeg < 12 ? 'low ' : altDeg > 50 ? 'high ' : '')

// Approximate on purpose — to the nearest half hour, and prefixed "around" by
// the caller. Nobody lying in bed needs the moon to the minute, and a precise
// 23:47 reads like a timetable. 24-hour, like the rest of the app (see
// Session's formatClock: toLocaleTimeString hands back 12-hour AM/PM in several
// locales, which reads worse here).
function aboutClock(ms) {
  const d = new Date(ms)
  d.setMinutes(Math.round(d.getMinutes() / 30) * 30, 0, 0) // 60 rolls the hour for us
  if (d.getHours() === 0 && d.getMinutes() === 0) return 'midnight'
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// "tonight" or "tomorrow", by Yoru's OWN night — which rolls at 4am, not
// midnight. That's the whole point: at 11pm, a moon coming up at 1am is still
// tonight to anyone awake to see it, even though the calendar disagrees.
const whenWord = (ms, now) => (nightKey(ms) === nightKey(now.getTime()) ? 'tonight' : 'tomorrow')

// The next time the moon actually comes up. moonArc deliberately resolves the
// window NEAREST now — so a moon that set an hour ago still shows the path it
// came down — which is the wrong question once it's gone: we want the next
// rise, not the last one. Scans forward for the first crossing up through the
// horizon, then refines it off the 10-minute grid.
const RISE_STEP_MIN = 10
const RISE_SPAN_H = 30 // a moon rises ~50 min later each day, so this always finds one
export function nextMoonrise(date, coords) {
  if (!coords) return null
  const t0 = date.getTime()
  const step = RISE_STEP_MIN * 60000
  let prev = moonPosition(date, coords)
  if (!prev) return null
  for (let i = 1; i <= (RISE_SPAN_H * 60) / RISE_STEP_MIN; i++) {
    const cur = moonPosition(new Date(t0 + i * step), coords)
    if (!cur) return null
    if (prev.altitude <= 0 && cur.altitude > 0) {
      const f = -prev.altitude / (cur.altitude - prev.altitude) // linear-interpolate the crossing
      const at = t0 + (i - 1 + f) * step
      const rp = moonPosition(new Date(at), coords)
      return { at, azimuth: rp ? rp.azimuth : cur.azimuth }
    }
    prev = cur
  }
  return null
}

// One line: what the moon is, and either where it is or when it's due.
// Without a location we can still name the phase — that's the same the world
// over at a given instant — but nothing about where it sits, so we say only
// what we actually know.
export function moonBrief(date = new Date(), coords = null) {
  const name = moonPhaseName(moonPhase(date).phase)
  if (!coords) return name
  const pos = moonPosition(date, coords)
  if (!pos) return name
  if (pos.altitude > 0) return `${name} · ${heightWord(pos.altitude)}in the ${compass(pos.azimuth)}`
  const rise = nextMoonrise(date, coords)
  if (!rise) return `${name} · below the horizon`
  return `${name} · rises ${whenWord(rise.at, date)} around ${aboutClock(rise.at)}, in the ${compass(rise.azimuth)}`
}

// ── Fixed points on the sky ──────────────────────────────────────────────
// Where a point at a given RA/Dec — a star, or a meteor shower's radiant —
// sits right now, in the same altitude/azimuth terms suncalc hands back for
// the sun and the moon. suncalc only does those two, so this is the standard
// equatorial → horizontal rotation by hand: sidereal time gives the hour
// angle, and the hour angle with the declination and your latitude give
// altitude and azimuth.
//
// Degrees in, degrees out, azimuth north-based clockwise — deliberately the
// same shape and convention suncalc returns, so the result drops straight into
// azToX/altToY alongside everything else rather than needing its own mapping.
export function starPosition(date, coords, raDeg, decDeg) {
  if (!coords || typeof coords.lat !== 'number' || typeof coords.lon !== 'number') return null
  const days = date.getTime() / 86400000 - 10957.5 // days since J2000.0 (2000-01-01T12:00Z)
  const gmst = 280.46061837 + 360.98564736629 * days
  const lst = (((gmst + coords.lon) % 360) + 360) % 360
  const H = ((lst - raDeg) * Math.PI) / 180 // hour angle
  const dec = (decDeg * Math.PI) / 180
  const lat = (coords.lat * Math.PI) / 180
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(H)
  const altitude = (Math.asin(Math.min(1, Math.max(-1, sinAlt))) * 180) / Math.PI
  // Azimuth comes out of atan2 measured from the SOUTH (+ toward the west) —
  // the classic form — so shift it by 180° into the north-based convention.
  const azS = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat))
  const azimuth = ((((azS * 180) / Math.PI + 180) % 360) + 360) % 360
  if (!Number.isFinite(altitude) || !Number.isFinite(azimuth)) return null
  return { altitude, azimuth }
}

// ── Meteor showers ───────────────────────────────────────────────────────
// Most nights a shooting star is pure chance, and the sky's rare, quiet
// sporadics are the whole of it. But on a handful of real dates the Earth
// ploughs through the dust left along a comet's orbit, and the meteors stop
// being random in both senses: they come several times more often, and they
// all streak away from a single point — the radiant, which is simply the
// direction we're flying into. Yoru follows the actual calendar, the same way
// the twilight wash only shows up when the sun really is near the horizon: on
// any other night this returns null and nothing changes.
//
// peakDoy — day-of-year of the nominal peak (real peaks wander a day either
// way between years; close enough to shape a rate curve). span — days either
// side still counted as active. rate — the multiplier at the very peak.
// ra/dec — the radiant's real position, so it rises and sets like anything
// else up there. That last part matters: the Perseids genuinely are sparse
// before Perseus clears the horizon, and a radiant that's still down should
// not be throwing meteors across the screen.
const SHOWERS = [
  { name: 'Quadrantids', peakDoy: 3, span: 7, rate: 3.2, ra: 230.0, dec: 49.5 },
  { name: 'Lyrids', peakDoy: 112, span: 5, rate: 2.2, ra: 271.4, dec: 33.6 },
  { name: 'Eta Aquariids', peakDoy: 126, span: 9, rate: 2.6, ra: 338.0, dec: -0.8 },
  { name: 'Perseids', peakDoy: 224, span: 12, rate: 4.0, ra: 48.2, dec: 58.1 },
  { name: 'Orionids', peakDoy: 294, span: 9, rate: 2.4, ra: 95.2, dec: 15.8 },
  { name: 'Leonids', peakDoy: 321, span: 7, rate: 2.4, ra: 154.2, dec: 21.6 },
  { name: 'Geminids', peakDoy: 348, span: 8, rate: 4.2, ra: 113.2, dec: 32.3 },
  { name: 'Ursids', peakDoy: 356, span: 4, rate: 1.8, ra: 217.1, dec: 75.8 },
]

export function dayOfYear(date) {
  const start = Date.UTC(date.getFullYear(), 0, 1)
  const here = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((here - start) / 86400000) + 1
}

// Signed day gap the short way round the year, so the Quadrantids — peaking
// Jan 3 with a window that opens the previous December — stay one continuous
// shower instead of being torn in half at New Year.
function dayGap(a, b) {
  let d = a - b
  while (d > 182.5) d -= 365
  while (d < -182.5) d += 365
  return d
}

// Tonight's shower, or null. `strength` is a bell centred on the peak: a
// trickle at the edges of the window, a real event for a night or two in the
// middle. When two windows overlap (December has three), the stronger wins.
export function meteorShower(date = new Date()) {
  let best = null
  const doy = dayOfYear(date)
  for (const s of SHOWERS) {
    const gap = Math.abs(dayGap(doy, s.peakDoy))
    if (gap > s.span) continue
    const strength = Math.exp(-(gap * gap) / (2 * (s.span / 2.4) ** 2))
    if (!best || strength > best.strength) best = { shower: s, strength }
  }
  return best
}

// Astronomical season (Northern hemisphere / Japan) for the drifting elements:
// spring → sakura, summer → fireflies, autumn → momiji, winter → snow.
export function season(date = new Date()) {
  const m = date.getMonth() + 1
  const d = date.getDate()
  const onOrAfter = (mm, dd) => m > mm || (m === mm && d >= dd)
  if (onOrAfter(12, 21) || !onOrAfter(3, 20)) return 'winter'
  if (!onOrAfter(6, 21)) return 'spring'
  if (!onOrAfter(9, 22)) return 'summer'
  return 'autumn'
}

// The moon's lit face at `phase`, as an SVG path over a unit disc centred on
// (0,0) — for icon-sized use, where drawMoon's gradients, maria and halo would
// only read as mud at a few pixels across. Same terminator-ellipse construction
// as drawMoon, just flat: the limb on the lit side, closed by the terminator.
//
// A path rather than a canvas drawing (which is what this was) so a glyph can
// sit inline in a line of TEXT and scale with the font, at any pixel density,
// with no backing store to size and nothing to redraw on a resize or a zoom.
//
// Returns '' at new moon — there is genuinely no lit face — so the caller can
// draw its outline alone rather than an empty space where a moon should be.
export function moonGlyphPath(phase) {
  const fraction = (1 - Math.cos(phase * 2 * Math.PI)) / 2
  if (fraction < 0.02) return ''
  const waxing = phase <= 0.5
  const ellipseW = Math.cos(phase * 2 * Math.PI)
  // The same two cases canvas encodes in its `anticlockwise` flags, in SVG's
  // terms: sweep-flag 1 is clockwise (y runs down the screen). The lit limb is
  // the right half waxing and the left half waning; the terminator bulges
  // toward the lit side for a crescent and away from it for a gibbous. At the
  // quarters the terminator's radius falls to 0, which SVG draws as a straight
  // line — exactly what a half-lit moon's edge is. At full it grows to the
  // whole disc and the two arcs close a plain circle. Neither needs a case.
  const limbSweep = waxing ? 1 : 0
  const termSweep = (ellipseW > 0 ? waxing : !waxing) ? 0 : 1
  return `M 0 -1 A 1 1 0 0 ${limbSweep} 0 1 A ${Math.abs(ellipseW).toFixed(4)} 1 0 0 ${termSweep} 0 -1 Z`
}
