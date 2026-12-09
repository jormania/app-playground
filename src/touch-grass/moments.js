// Esoteric / astronomical "moments" through the year — solstices, equinoxes,
// the pagan cross-quarter sabbats, meteor showers, zodiac ingresses, perihelion
// /aphelion, and full/new moons. Pure & date-driven.
// No Christian feasts — only what sits naturally in the tarot/celestial scheme.
//
// The astronomical ones are computed, not looked up: equinoxes, solstices and
// the Sun's entry into each sign fall on the local day the Sun reaches that
// longitude; perihelion and aphelion on the day of Earth's apsis; the new and
// full moon only on the day of the exact instant. Fixed dates were a day off
// for more than a third of sign changes, and contradicted each other (the
// solstice on the 21st, Capricorn on the 22nd).
import { nextSunLongitude, earthApsis, nextMoonPhase, sameLocalDay, startOfDay, SIGN_ORDER } from './astro.js'

// turning points of the solar year, at the Sun's longitude
const SOLAR = [
  { key: 'spring-equinox', lon: 0, name: 'the Spring Equinox', theme: 'day and night in perfect balance as the year tilts toward growth' },
  { key: 'summer-solstice', lon: 90, name: 'the Summer Solstice', theme: 'the longest day, the sun crowned at its zenith and most generous' },
  { key: 'autumn-equinox', lon: 180, name: 'the Autumn Equinox', theme: 'the scales of light and dark level again before the long descent' },
  { key: 'winter-solstice', lon: 270, name: 'the Winter Solstice', theme: 'the longest night, the still point where the light is reborn' },
]

const FIXED = [
  // the cross-quarter sabbats
  { key: 'imbolc',     month: 2,  day: 1,  name: 'Imbolc', theme: 'the first quickening beneath frozen ground, a single candle against winter' },
  { key: 'beltane',    month: 5,  day: 1,  name: 'Beltane', theme: 'the fire-festival of bloom and union, spring tipping into summer' },
  { key: 'lughnasadh', month: 8,  day: 1,  name: 'Lughnasadh', theme: 'the first harvest, the year beginning quietly to die' },
  { key: 'samhain',    month: 10, day: 31, name: 'Samhain', theme: 'the night the veil wears thin and the dead draw near', window: 1 },

  // meteor showers (peak ± a night)
  { key: 'quadrantids', month: 1,  day: 3,  name: 'the Quadrantids', theme: 'a brief, sharp fall of winter meteors', meteor: true, window: 1 },
  { key: 'lyrids',      month: 4,  day: 22, name: 'the Lyrids', theme: 'old comet-dust streaking the spring sky', meteor: true, window: 1 },
  { key: 'eta-aquariids', month: 5, day: 6, name: 'the Eta Aquariids', theme: 'fragments of Halley raining before dawn', meteor: true, window: 1 },
  { key: 'delta-aquariids', month: 7, day: 30, name: 'the Delta Aquariids', theme: 'a slow drizzle of midsummer meteors', meteor: true, window: 1 },
  { key: 'perseids',    month: 8,  day: 12, name: 'the Perseids', theme: 'the sky shedding fire on the warmest nights', meteor: true, window: 1 },
  { key: 'draconids',   month: 10, day: 8,  name: 'the Draconids', theme: 'the dragon breathing slow sparks out of the northern dark', meteor: true, window: 1 },
  { key: 'orionids',    month: 10, day: 21, name: 'the Orionids', theme: 'swift meteors loosed from the hunter', meteor: true, window: 1 },
  { key: 'leonids',     month: 11, day: 17, name: 'the Leonids', theme: "the lion's brief storm of shooting stars", meteor: true, window: 1 },
  { key: 'geminids',    month: 12, day: 14, name: 'the Geminids', theme: 'the richest fall of the year, slow and bright', meteor: true, window: 1 },
  { key: 'ursids',      month: 12, day: 22, name: 'the Ursids', theme: 'a quiet shower around the longest night', meteor: true, window: 1 },
]

function withinWindow(date, month, day, window) {
  const y = date.getFullYear()
  const ev = new Date(y, month - 1, day)
  const cur = new Date(y, date.getMonth(), date.getDate())
  return Math.abs(Math.round((cur - ev) / 86400000)) <= (window || 0)
}

const cap = (s) => s[0].toUpperCase() + s.slice(1)

const APSIDES = {
  perihelion: { name: 'Perihelion', theme: 'Earth swung closest to the sun, though the world lies cold' },
  aphelion: { name: 'Aphelion', theme: 'Earth at its farthest from the sun, though the world lies warm' },
}
const NEW_MOON = { key: 'new-moon', name: 'a New Moon', theme: 'the moon gone dark, the sky holding its breath' }
const FULL_MOON = { key: 'full-moon', name: 'a Full Moon', theme: 'the moon full and watchful, the tides of the strange at their height' }

// The second argument (the moon's phase) is no longer needed: the new and full
// moon are found from the date. It is accepted and ignored so callers keep working.
export function getActiveMoments(date) {
  const out = []
  const dayStart = startOfDay(date)
  const yearStart = new Date(date.getFullYear(), 0, 1)

  for (const ev of SOLAR) {
    if (sameLocalDay(nextSunLongitude(ev.lon, yearStart), date)) out.push({ key: ev.key, name: ev.name, theme: ev.theme, meteor: false })
  }
  for (const ev of FIXED) {
    if (withinWindow(date, ev.month, ev.day, ev.window)) {
      out.push({ key: ev.key, name: ev.name, theme: ev.theme, meteor: !!ev.meteor })
    }
  }
  if (sameLocalDay(earthApsis(date.getFullYear()), date)) out.push({ key: 'perihelion', ...APSIDES.perihelion, meteor: false })
  if (sameLocalDay(earthApsis(date.getFullYear(), true), date)) out.push({ key: 'aphelion', ...APSIDES.aphelion, meteor: false })

  // the sign the Sun enters today, if it enters one
  for (let i = 0; i < 12; i++) {
    if (sameLocalDay(nextSunLongitude(i * 30, yearStart), date)) {
      const sign = cap(SIGN_ORDER[i])
      out.push({
        key: 'ingress-' + SIGN_ORDER[i],
        name: `the Sun's entry into ${sign}`,
        theme: `the Sun crossing into ${sign}, a spoke of the zodiac wheel turning`,
      })
    }
  }

  if (sameLocalDay(nextMoonPhase(0, dayStart), date)) out.push({ ...NEW_MOON })
  if (sameLocalDay(nextMoonPhase(0.5, dayStart), date)) out.push({ ...FULL_MOON })
  return out
}

// for the ?event= preview override
export function getMomentByKey(key) {
  if (key === 'full-moon') return { ...FULL_MOON }
  if (key === 'new-moon') return { ...NEW_MOON }
  if (APSIDES[key]) return { key, ...APSIDES[key], meteor: false }
  const ev = SOLAR.find(e => e.key === key) || FIXED.find(e => e.key === key)
  return ev ? { key: ev.key, name: ev.name, theme: ev.theme, meteor: !!ev.meteor } : null
}
