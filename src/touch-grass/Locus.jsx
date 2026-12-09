import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { useWorld } from './world.jsx'
import { getNextSunAnchor } from './context.js'
import { nextMoonPhase, calendarDaysUntil, startOfDay, SIGN_ORDER } from './astro.js'
import { getZodiac, daysToNextSign } from './zodiac.js'
import { weatherWord } from './weather.js'
import ForecastGlyph from './WeatherGlyph.jsx'
import Sparkle from './Sparkle.jsx'

// A faint "you are here" line under the card: the place, the weather, the next
// turn of the day, the moon and the sign. Each reading wears a small coloured
// glyph with a soft dark halo, and the text is bright cream with a dark outline,
// so the line reads over any ground.
//
// It is one line that ticks sideways, so the card above it can take the height
// three wrapped rows used to cost. When everything fits, it stands still and
// centred. Under reduced motion, or with the app's Motion switch off, it never
// moves: the line scrolls by finger instead. A tap pauses or resumes it.
// The separator can be previewed with ?sep=hairline|gap|dot|slash|sparkle.

// ticker speed, in px per second; durations are rounded to whole steps so the
// minute-by-minute change in "sunset in 1h 39m" doesn't make the line jump
const TICK_PX_S = 34
const DUR_STEP_S = 4

// shared palette for the little pictures
const C = {
  gold: '#e7c24a', amber: '#f0b429', slate: '#8294ac', slate2: '#6f86a6', window: '#f4cc55',
  sea: '#5aa6c4', leaf: '#5a9a5f', trunk: '#8a5a3c', rock: '#8a93a0', snow: '#eef3f6',
  grass: '#6fae72', silver: '#dfe6ef',
}

const BIOME_GLYPH = {
  coast: (
    <g fill="none" stroke={C.sea} strokeWidth="1.9" strokeLinecap="round">
      <path d="M3 12 q3 -2.6 6 0 t6 0 t6 0" />
      <path d="M3 17 q3 -2.6 6 0 t6 0 t6 0" />
    </g>
  ),
  forest: (
    <g>
      <path d="M12 3 L6 12 H9 L5 18 H19 L15 12 H18 Z" fill={C.leaf} />
      <rect x="11" y="17" width="2" height="4" fill={C.trunk} />
    </g>
  ),
  city: (
    <g>
      <rect x="3" y="11" width="6.6" height="10" rx="0.6" fill={C.slate} />
      <rect x="11" y="5" width="7.6" height="16" rx="0.6" fill={C.slate2} />
      <g fill={C.window}>
        <rect x="12.6" y="8" width="1.5" height="1.5" /><rect x="15.4" y="8" width="1.5" height="1.5" />
        <rect x="12.6" y="11.5" width="1.5" height="1.5" /><rect x="5.3" y="14" width="1.5" height="1.5" />
      </g>
    </g>
  ),
  mountain: (
    <g>
      <path d="M2 20 L9 7 L13 13 L16 9 L22 20 Z" fill={C.rock} />
      <path d="M9 7 L11.1 10 L6.9 10 Z" fill={C.snow} />
      <path d="M16 9 L17.5 11 L14.5 11 Z" fill={C.snow} />
    </g>
  ),
  plain: <path d="M2 20 q4 -5 8 -2 q4 -5 8 -2 q2 1 4 0 V21 H2 Z" fill={C.grass} />,
}

// a full golden sun — for the noon turn
const SUN_FULL = (
  <g>
    <g stroke={C.gold} strokeWidth="1.7" strokeLinecap="round">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return <line key={i} x1={12 + Math.cos(a) * 7} y1={12 + Math.sin(a) * 7} x2={12 + Math.cos(a) * 9.7} y2={12 + Math.sin(a) * 9.7} />
      })}
    </g>
    <circle cx="12" cy="12" r="4.4" fill={C.amber} />
  </g>
)

// a sun on the horizon — for sunrise / sunset turns
const SUN_HORIZON = (
  <g>
    <path d="M7 17 A5 5 0 0 1 17 17 Z" fill={C.amber} />
    <line x1="3" y1="17" x2="21" y2="17" stroke={C.gold} strokeWidth="1.7" strokeLinecap="round" />
    <g stroke={C.gold} strokeWidth="1.5" strokeLinecap="round">
      <line x1="12" y1="5" x2="12" y2="8" /><line x1="5" y1="9.5" x2="6.8" y2="11" /><line x1="19" y1="9.5" x2="17.2" y2="11" />
    </g>
  </g>
)

// a silver crescent — for the midnight turn
const CRESCENT = <path d="M16.5 13.5 A6 6 0 1 1 11 6 A4.6 4.6 0 0 0 16.5 13.5 Z" fill={C.silver} />

// the lovely full moon — a warm gradient disc with a few faint craters
const MOON = (
  <g>
    <defs>
      <radialGradient id="tg-moon" cx="38%" cy="34%" r="78%">
        <stop offset="0" stopColor="#fff7e0" />
        <stop offset="0.62" stopColor="#f2e2ac" />
        <stop offset="1" stopColor="#e7c97e" />
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="9.5" fill="url(#tg-moon)" />
    <circle cx="9" cy="9" r="1.5" fill="#dcc07a" opacity="0.55" />
    <circle cx="14.6" cy="13.2" r="2" fill="#dcc07a" opacity="0.5" />
    <circle cx="9.8" cy="15.2" r="1.1" fill="#dcc07a" opacity="0.5" />
  </g>
)

// a small zodiac wheel — for the current sign
const ZODIAC = (
  <g>
    <circle cx="12" cy="12" r="8" fill="none" stroke={C.gold} strokeWidth="1.8" />
    <circle cx="12" cy="12" r="2.4" fill={C.amber} />
  </g>
)

const ANCHOR_GLYPH = { sunrise: SUN_HORIZON, noon: SUN_FULL, sunset: SUN_HORIZON, midnight: CRESCENT }
const ANCHOR_LABEL = { sunrise: 'sunrise', noon: 'noon', sunset: 'sunset', midnight: 'midnight' }

// the separator between readings — switchable for previewing (?sep=)
function readSep() {
  // default 'sparkle': on a loop the line has no ends, so something has to mark
  // where one reading stops and the next begins
  try { return new URLSearchParams(window.location.search).get('sep') || 'sparkle' } catch (_) { return 'sparkle' }
}
function Separator({ mode }) {
  if (mode === 'gap') return <span className="tg-locus-gap" />
  if (mode === 'dot') return <span className="tg-locus-mark">·</span>
  if (mode === 'slash') return <span className="tg-locus-mark">/</span>
  if (mode === 'sparkle') return <Sparkle className="tg-locus-sep" />
  return <span className="tg-locus-rule" /> // hairline (default)
}

function untilWords(ms) {
  if (ms < 60000) return 'under a minute'
  const m = Math.round(ms / 60000)
  const h = Math.floor(m / 60), mm = m % 60
  return h > 0 ? `${h}h ${mm}m` : `${mm}m`
}

const Glyph = ({ children }) => <svg viewBox="0 0 24 24">{children}</svg>

export default function Locus({ still = false }) {
  const { biome, moon, weather, coords, now } = useWorld()

  // ---- the readings ----
  const anchor = getNextSunAnchor(new Date(now), coords)
  const remaining = anchor.at.getTime() - now.getTime()
  const sunText = remaining > 0 ? `${ANCHOR_LABEL[anchor.key]} in ${untilWords(remaining)}` : null

  // calendar days to the exact full moon, so "full moon tonight" lands on the day of it
  const toFull = moon ? calendarDaysUntil(nextMoonPhase(0.5, startOfDay(new Date(now))), new Date(now)) : null
  const moonText = toFull == null ? null
    : toFull <= 0 ? 'full moon tonight'
    : `${toFull}d to full moon`

  // the current sign and how long until the wheel turns to the next — phrased to
  // echo the moon reading beside it ("23d to leo")
  const signDate = new Date(now)
  const sign = getZodiac(signDate)
  const signDays = daysToNextSign(signDate)
  const nextSign = SIGN_ORDER[(SIGN_ORDER.indexOf(sign) + 1) % 12]
  const signText = signDays == null ? null
    : signDays <= 0 ? `${sign} · ${nextSign} today`
    : `${sign} · ${signDays}d to ${nextSign}`

  const cond = weather && weather.condition
  const windy = weather && (weather.wind || 0) >= 28 && !['rain', 'snow', 'thunder'].includes(cond)
  const wxText = cond
    ? [weatherWord(cond), Number.isFinite(weather.temp) ? `${Math.round(weather.temp)}°` : null, windy ? 'windy' : null].filter(Boolean).join(' · ')
    : null

  // Order, left → right, from the ground up and outward: where you are, what it's
  // doing, where the day is going, the moon, the sign. Short enough that on many
  // days it fits without needing to tick at all.
  const sep = readSep()
  const segs = []
  if (biome) segs.push({ key: 'place', glyph: <Glyph>{BIOME_GLYPH[biome]}</Glyph>, text: biome })
  if (wxText) segs.push({ key: 'wx', glyph: <ForecastGlyph condition={cond} />, text: wxText })
  if (sunText) segs.push({ key: 'sun', glyph: <Glyph>{ANCHOR_GLYPH[anchor.key] || SUN_FULL}</Glyph>, text: sunText })
  if (moonText) segs.push({ key: 'moon', glyph: <Glyph>{MOON}</Glyph>, text: moonText })
  if (signText) segs.push({ key: 'sign', glyph: <Glyph>{ZODIAC}</Glyph>, text: signText })

  const viewRef = useRef(null)
  const copyRef = useRef(null)
  const [tick, setTick] = useState(null) // { dur } when the line overflows
  const [paused, setPaused] = useState(false)
  const sig = segs.map(s => s.text).join('|')

  useLayoutEffect(() => {
    const view = viewRef.current, copy = copyRef.current
    if (!view || !copy) return undefined
    const measure = () => {
      // the copy carries its trailing separator; without it, it is a little narrower
      const w = copy.scrollWidth
      if (w > view.clientWidth + 1) {
        const dur = Math.max(DUR_STEP_S, Math.round(w / TICK_PX_S / DUR_STEP_S) * DUR_STEP_S)
        setTick(t => (t && t.dur === dur ? t : { dur }))
      } else setTick(null)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(view)
    return () => ro.disconnect()
  }, [sig])

  if (!segs.length) return null

  const items = (copy) => segs.map((s, i) => (
    <Fragment key={s.key}>
      {i > 0 && sep !== 'gap' && <li className="tg-locus-sepitem" aria-hidden="true"><Separator mode={sep} /></li>}
      <li className="tg-locus-item"><span aria-hidden="true" className="tg-locus-glyph">{s.glyph}</span><span>{s.text}</span></li>
      {copy && i === segs.length - 1 && <li className="tg-locus-sepitem tg-locus-tail" aria-hidden="true"><Separator mode={sep === 'gap' ? 'sparkle' : sep} /></li>}
    </Fragment>
  ))

  const moving = !!tick && !still
  const cls = ['tg-locus', tick ? 'is-long' : '', moving ? 'is-ticking' : '', moving && paused ? 'is-paused' : ''].filter(Boolean).join(' ')
  return (
    <div
      className={cls}
      ref={viewRef}
      style={tick ? { '--tg-tick-dur': `${tick.dur}s` } : undefined}
      // a tap pauses or resumes; hover and keyboard focus pause it in CSS
      onClick={moving ? () => setPaused(p => !p) : undefined}
      tabIndex={moving ? 0 : undefined}
    >
      <div className="tg-locus-track">
        <ul className="tg-locus-copy" ref={copyRef} aria-label="Outside now">{items(moving)}</ul>
        {moving && <ul className="tg-locus-copy" aria-hidden="true">{items(true)}</ul>}
      </div>
    </div>
  )
}
