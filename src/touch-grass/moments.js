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

// Eclipses, 2026–2030. Greatest-eclipse instants from NASA's eclipse decade
// tables (Espenak, GSFC), given there in Terrestrial Time; ΔT (~70 s) is taken
// off to get UTC, so the local day comes out right (2029 Dec 20 22:43 UTC is
// already the 21st in Bucharest). Penumbral lunar eclipses are left out: the
// moon barely dims and nobody would notice. Where each is seen is NASA's own
// region text; the app does not claim any of them is visible where you are.
// Extend this table past 2030 from the same source.
const ECLIPSES = [
  ['2026-02-17T12:13:05', 'solar-annular', 'a ring of fire over Antarctica, the sun worn thin as a wedding band'],
  ['2026-03-03T11:34:52', 'lunar-total', 'the moon turned copper over the Pacific and the Americas, the earth\'s shadow laid across it'],
  ['2026-08-12T17:47:05', 'solar-total', 'the sun put out over Greenland, Iceland and Spain, day snapped shut for a minute or two'],
  ['2026-08-28T04:14:04', 'lunar-partial', 'the earth\'s shadow taking a bite from the setting moon, seen from Europe, Africa and the Americas'],
  ['2027-02-06T16:00:47', 'solar-annular', 'a ring of fire over Chile, Argentina and the South Atlantic'],
  ['2027-08-02T10:07:49', 'solar-total', 'the sun gone dark over Spain, North Africa and Egypt, a bite taken from it across Europe'],
  ['2028-01-12T04:14:13', 'lunar-partial', 'the earth\'s shadow edging across the moon before dawn, seen from Europe, Africa and the Americas'],
  ['2028-01-26T15:08:58', 'solar-annular', 'a ring of fire from South America to Spain and Portugal at sunset'],
  ['2028-07-06T18:20:57', 'lunar-partial', 'the earth\'s shadow on the rising moon, seen from Europe, Africa, Asia and Australia'],
  ['2028-07-22T02:56:39', 'solar-total', 'the sun put out over Australia and New Zealand'],
  ['2028-12-31T16:53:15', 'lunar-total', 'the moon turned copper on the year\'s last evening, seen from Europe, Africa and Asia'],
  ['2029-01-14T17:13:47', 'solar-partial', 'a bite taken from the sun over North America'],
  ['2029-06-12T04:06:13', 'solar-partial', 'a bite taken from the midnight sun over the Arctic and Scandinavia'],
  ['2029-06-26T03:23:22', 'lunar-total', 'the moon turned copper in the short summer night, seen from Europe, Africa and the Americas'],
  ['2029-07-11T15:37:18', 'solar-partial', 'a bite taken from the sun over the far south of Chile and Argentina'],
  ['2029-12-05T15:03:57', 'solar-partial', 'a bite taken from the sun over Patagonia and Antarctica'],
  ['2029-12-20T22:43:12', 'lunar-total', 'the moon turned copper in the deep of winter, seen from Europe, Africa, Asia and the Americas'],
  ['2030-06-01T06:29:13', 'solar-annular', 'a ring of fire from North Africa through Greece and Turkey, a bite taken from the sun across Europe'],
  ['2030-06-15T18:34:34', 'lunar-partial', 'the earth\'s shadow on the rising moon, seen from Europe, Africa and Asia'],
  ['2030-11-25T06:51:37', 'solar-total', 'the sun put out over southern Africa and Australia'],
]
const ECLIPSE_NAME = {
  'solar-total': 'a total eclipse of the Sun',
  'solar-annular': 'an annular eclipse of the Sun',
  'solar-partial': 'a partial eclipse of the Sun',
  'lunar-total': 'a total eclipse of the Moon',
  'lunar-partial': 'a partial eclipse of the Moon',
}
const DELTA_T_MS = 70000
const eclipseInstant = (iso) => new Date(Date.parse(iso + 'Z') - DELTA_T_MS)
const eclipseMoment = (kind, theme) => ({ key: 'eclipse-' + kind, name: ECLIPSE_NAME[kind], theme, meteor: false })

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

  for (const [iso, kind, theme] of ECLIPSES) {
    if (sameLocalDay(eclipseInstant(iso), date)) out.push(eclipseMoment(kind, theme))
  }

  if (sameLocalDay(nextMoonPhase(0, dayStart), date)) out.push({ ...NEW_MOON })
  if (sameLocalDay(nextMoonPhase(0.5, dayStart), date)) out.push({ ...FULL_MOON })
  return out
}

// for the ?event= preview override
export function getMomentByKey(key) {
  if (key === 'full-moon') return { ...FULL_MOON }
  if (key === 'new-moon') return { ...NEW_MOON }
  if (key.startsWith('eclipse-')) {
    const ev = ECLIPSES.find(e => 'eclipse-' + e[1] === key)
    return ev ? eclipseMoment(ev[1], ev[2]) : null
  }
  if (APSIDES[key]) return { key, ...APSIDES[key], meteor: false }
  const ev = SOLAR.find(e => e.key === key) || FIXED.find(e => e.key === key)
  return ev ? { key: ev.key, name: ev.name, theme: ev.theme, meteor: !!ev.meteor } : null
}
