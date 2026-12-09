// The few astronomical instants Touch Grass names: when the Sun crosses a
// given ecliptic longitude (equinoxes, solstices, the start of each zodiac
// sign), Earth's perihelion and aphelion, and the exact new and full moon.
// All return real instants (Date); callers turn them into local calendar days.
// Accuracy is minutes for the Sun, a few hours for the apsides and the moon,
// which is what a "today is …" line needs. No dependencies beyond suncalc.
import { getMoonIllumination } from 'suncalc'

const RAD = Math.PI / 180
const DAY = 86400000

// Apparent geocentric longitude of the Sun, degrees [0, 360).
// Meeus, Astronomical Algorithms, ch. 25 (low precision, ~0.01°).
export function sunLongitude(date) {
  const T = (date.getTime() / DAY + 2440587.5 - 2451545) / 36525
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * RAD)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M * RAD)
    + 0.000289 * Math.sin(3 * M * RAD)
  const omega = 125.04 - 1934.136 * T
  const lon = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD)
  return ((lon % 360) + 360) % 360
}

// how far the Sun still has to go to reach `target`, in (0, 360]
function aheadOf(target, lon) {
  const d = ((target - lon) % 360 + 360) % 360
  return d === 0 ? 360 : d
}

// The next instant at or after `from` when the Sun reaches longitude `target`.
export function nextSunLongitude(target, from) {
  let lo = from.getTime()
  // the Sun moves a little under 1° a day: step a day at a time, then bisect
  let prev = aheadOf(target, sunLongitude(new Date(lo)))
  if (prev < 1e-6) return new Date(lo)
  for (let i = 0; i < 380; i++) {
    const hi = lo + DAY
    const now = aheadOf(target, sunLongitude(new Date(hi)))
    if (now > prev) { // wrapped past the target inside this day
      let a = lo, b = hi
      for (let k = 0; k < 40; k++) {
        const m = (a + b) / 2
        // just short of the target the gap is tiny; just past it, nearly 360
        if (aheadOf(target, sunLongitude(new Date(m))) > 180) b = m
        else a = m
      }
      return new Date(b)
    }
    prev = now
    lo = hi
  }
  return null
}

// The sign the Sun is in at an instant (tropical zodiac), Aries first.
export const SIGN_ORDER = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo',
  'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces']
export function signAt(date) {
  return SIGN_ORDER[Math.floor(sunLongitude(date) / 30) % 12]
}

// Earth's perihelion (or aphelion) in a given year.
// Meeus, ch. 38: the mean instant plus the main planetary corrections.
export function earthApsis(year, aphelion = false) {
  let k = Math.round((year - 2000.01) * 0.99997)
  if (aphelion) k += 0.5
  let jde = 2451547.507 + 365.2596358 * k + 0.0000000156 * k * k
  const A1 = (328.41 + 132.788585 * k) * RAD
  const A2 = (316.13 + 584.903153 * k) * RAD
  const A3 = (346.20 + 450.380738 * k) * RAD
  const A4 = (136.95 + 659.306737 * k) * RAD
  const A5 = (249.52 + 329.653368 * k) * RAD
  jde += aphelion
    ? -1.352 * Math.sin(A1) + 0.061 * Math.sin(A2) + 0.062 * Math.sin(A3) + 0.029 * Math.sin(A4) + 0.031 * Math.sin(A5)
    : 1.278 * Math.sin(A1) - 0.055 * Math.sin(A2) - 0.091 * Math.sin(A3) - 0.056 * Math.sin(A4) - 0.045 * Math.sin(A5)
  return new Date((jde - 2440587.5) * DAY)
}

// The next instant at or after `from` when the moon is new (target 0) or full
// (target 0.5), from suncalc's phase: step six hours, then bisect.
function phaseGap(target, date) {
  const p = getMoonIllumination(date).phase
  return ((target - p) % 1 + 1) % 1 // how far the moon still has to go, [0, 1)
}
export function nextMoonPhase(target, from) {
  let lo = from.getTime()
  let prev = phaseGap(target, new Date(lo))
  const STEP = 6 * 3600000
  for (let i = 0; i < 130; i++) {
    const hi = lo + STEP
    const now = phaseGap(target, new Date(hi))
    if (now > prev + 0.5) { // passed the target inside this step
      let a = lo, b = hi
      for (let k = 0; k < 30; k++) {
        const m = (a + b) / 2
        if (phaseGap(target, new Date(m)) > 0.5) b = m
        else a = m
      }
      return new Date(b)
    }
    prev = now
    lo = hi
  }
  return null
}

// local midnight at the start of the date's calendar day
export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

// whether an instant falls on the same local calendar day as `date`
export function sameLocalDay(instant, date) {
  return !!instant && instant.getFullYear() === date.getFullYear()
    && instant.getMonth() === date.getMonth() && instant.getDate() === date.getDate()
}

// whole local calendar days from `date` to `instant` (0 = the same day)
export function calendarDaysUntil(instant, date) {
  const a = startOfDay(date), b = startOfDay(instant)
  return Math.round((b - a) / DAY)
}
