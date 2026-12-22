import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import LoadingLine from './LoadingLine.jsx'
import { useWorld } from './world.jsx'
import ThresholdFill from './ThresholdFill.jsx'
import { describeSetting, describeMoments, settingKey, timeoutSignal } from './engine.js'
import { extractAnthropicText, MODEL_HAIKU, noThinking } from '../shared/anthropic'
import { usage } from './usage.js'

const FALLBACKS = [
  'The world is larger than this screen',
  'Nothing to find here. Everything out there',
  'This tab will still be here when you get back',
  'The app works better when you\'re not looking at it',
  'Whatever\'s out there has been waiting',
  'Somewhere nearby, something impossible is sitting in the grass',
  'Your phone will survive without you',
  'The best things don\'t load',
  'Close enough to outside that you can almost smell it',
  'Everything you\'re looking for is the wrong size to fit on this screen',
]

// taglines read as quiet sentences, so they end with a full stop (like the finds
// and the Tonight line); add one if it's missing
const ensureStop = (s) => (s && !/[.!?…]$/.test(s) ? s + '.' : s)

function randomFallback() {
  return ensureStop(FALLBACKS[Math.floor(Math.random() * FALLBACKS.length)])
}

// rotating creative lenses, one drawn at random per call, to keep each message
// fresh and steer it down a different path than last time (scope/limits unchanged)
const rand = (a) => a[Math.floor(Math.random() * a.length)]
const INVITE_ANGLES = ['a soft beckon', 'a dare', 'a hush', 'a promise', 'a question', 'a quiet command', 'a lure', 'a small spell', 'a confidence']
const TAGLINE_FLAVOURS = ['wry and modern', 'dreamy and hushed', 'a tiny paradox', 'gently teasing', 'plainspoken and warm', 'a wink at the screen-bound', 'wistful', 'sly']
const TONIGHT_FACETS = ['the lie of the land — your biome', 'the season and the turning year', 'the hour and its quality of light', 'the place itself', 'a small living thing abroad right now', 'a sound or quiet of the night']
const ALMANAC_SENSES = ['what you would HEAR out there now', 'what you would SMELL', 'what is MOVING — birds, insects, animals', 'what is in BLOOM or going over', 'the quality of the LIGHT', 'a creature or plant astir this week']

// Short invitations to step outside — the card's heading. A different way of
// saying "touch grass" without those words (the masthead already carries them).
// Used as fallbacks when there's no API key, and as a safety net for the AI.
// Time-neutral ones plus a set matched to the hour, so the fallback never says
// "chase the light" at night or invokes the moon by day.
const INVITES_ANY = [
  'Wander Out', 'Slip Away', 'Roam Free', 'Venture Forth', 'Get Lost',
  'Drift Away', 'Into the Open', 'Leave the Glow', 'Find the Edge',
  'Be Somewhere Real', 'Outside Is Waiting', 'Step Outside', 'Off You Go',
]
const INVITES_BY_TOD = {
  dawn:  ['Greet the Dawn', 'Meet the Morning', 'Follow First Birds', 'Into First Light'],
  day:   ['Chase the Sun', 'Find the Light', 'Into the Day', 'Follow the Light'],
  dusk:  ['Chase Dusk', 'Catch Last Light', 'Into the Gold', 'Meet the Evening'],
  night: ['Under the Moon', 'Follow the Stars', 'Into the Dark', 'Meet the Night'],
}

function randomInvite(timeOfDay) {
  const pool = INVITES_ANY.concat(INVITES_BY_TOD[timeOfDay] || [])
  return pool[Math.floor(Math.random() * pool.length)]
}

const MINOR_WORDS = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'in', 'into', 'on', 'by', 'with', 'for', 'at', 'from'])

// keep only a clean 1–3 word invite that avoids touch/grass, in light title case
function cleanInvite(s) {
  if (!s || typeof s !== 'string') return null
  if (/touch|grass/i.test(s)) return null
  const words = s.trim().replace(/["'.]/g, '').split(/\s+/).filter(Boolean)
  if (words.length < 1 || words.length > 3) return null
  return words
    .map((w, i) => {
      const lw = w.toLowerCase()
      if (i > 0 && MINOR_WORDS.has(lw)) return lw
      return lw.charAt(0).toUpperCase() + lw.slice(1)
    })
    .join(' ')
}

// a varied, stable colour per moment (so the event "pops" unpredictably)
const MOMENT_PALETTE = ['#e2a92f', '#3ab0c0', '#c060e0', '#df5b3f', '#6fae72', '#5a9fd4', '#d4738f', '#c49830']
function momentColor(key) {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return MOMENT_PALETTE[h % MOMENT_PALETTE.length]
}

// the extra "reading" the oracle writes for the Threshold's chosen display:
//   tonight → a short atmospheric "Tonight, …" fragment
//   almanac → one bright, enticing line of nature's call (the living world now)
//   arc     → none (it's pure data)
function readingSpec(mode) {
  if (mode === 'tonight') return `\n"reading": ONE short, COMPLETE fragment beginning with "Tonight," and ending with a period — at most FIVE words after "Tonight,", a whole image that never trails off and never ends on a word like "the", "a", "of", "to", "with", or "and". Never a second sentence. Each visit, lean on a DIFFERENT facet and vary widely: the lie of the land (coast, forest, city, mountain, plain), the season and the turning year, the hour and its light, the place itself, a living thing abroad now. Do NOT mention temperature — no warmth, heat, cold, "warm", or "holds the heat" — and do not default to stillness, exhaling, or the sky. Examples across facets: "Tonight, the tideline keeps glowing." (coast) · "Tonight, the pines stand close." (forest) · "Tonight, the streets empty out." (city) · "Tonight, thin air sharpens the dark." (mountain) · "Tonight, the meadow lies open." (plain) · "Tonight, midsummer lingers late." (season).`
  if (mode === 'almanac') return `\n"reading": one line under 14 words, no trailing punctuation — nature's call: paint what the living world just outside is doing right now in bright, enticing, sensory words, true to the season, hour, place and weather below. Inviting, never a forecast.`
  return ''
}

// Exported for the live API check (scripts/anthropic.live.test.js).
export async function fetchThreshold(apiKey, ctx, mode) {
  const wantReading = mode === 'tonight' || mode === 'almanac'
  const lens = ` This time, lean fresh — invite: ${rand(INVITE_ANGLES)}; tagline: ${rand(TAGLINE_FLAVOURS)}.`
    + (mode === 'tonight' ? ` Reading: dwell on ${rand(TONIGHT_FACETS)}.`
      : mode === 'almanac' ? ` Reading: foreground ${rand(ALMANAC_SENSES)}.` : '')
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: timeoutSignal(),
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL_HAIKU,
      max_tokens: 160,
      ...noThinking(MODEL_HAIKU),
      temperature: 1,
      system: `You write the home screen of a walking app whose whole purpose is to get the user to put the phone down and go outside. Respond with valid JSON only: {"invite": "...", "tagline": "..."${wantReading ? ', "reading": "..."' : ''}}.
"invite": one to three words (lean short when you can), Title Case — a fresh, compelling call to step outside (e.g. "Slip Away", "Leave the Glow", "Into the Gold"). It is really an invitation to touch grass, said another way. Never exceed three words. Never use the words "touch" or "grass". Vary it; surprise me.
"tagline": one line under 12 words — dreamy, witty, a quiet play on leaving the screen for the world. No quotes. End it with a single full stop.${readingSpec(mode)}
Everything MUST fit the real time of day stated below. At night never invoke the sun, daylight, dawn, or "chasing the light"; by day never invoke the moon, stars, or the dark. Match what is actually outside right now.`,
      messages: [{
        role: 'user',
        content: `Compose for right now. ${describeSetting(ctx)}${(ctx.moments && ctx.moments.length) ? ` Today is ${describeMoments(ctx.moments)} — you may nod to it.` : ''} Let the hour above guide the imagery — the light by day, the moon and dark by night.${lens}`,
      }],
    }),
  })
  if (!res.ok) throw new Error(`API ${res.status}`)
  const data = await res.json()
  usage.recordUsage(MODEL_HAIKU, data?.usage, new Date(), 'threshold')
  const text = extractAnthropicText(data).trim()
  const start = text.indexOf('{'), end = text.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('no JSON in response')
  const parsed = JSON.parse(text.slice(start, end + 1))
  const tagline = ensureStop((parsed.tagline || '').trim().replace(/^["']+|["']+$/g, '').replace(/\s+$/, ''))
  let reading = wantReading ? (parsed.reading || '').trim().replace(/^["']|["']$/g, '') : null
  // hard cap the Tonight fragment: one sentence, at most five words after "Tonight,"
  if (reading && mode === 'tonight') reading = clampTonight(reading)
  return {
    invite: cleanInvite(parsed.invite) || randomInvite(ctx.timeOfDay),
    tagline: tagline || randomFallback(),
    reading: reading || (mode === 'tonight' ? randomTonight() : null),
  }
}

// complete "Tonight, …" fragments, used only if the model overshoots — better a
// whole short line than a truncated one cut off mid-phrase ("…holds the.")
const TONIGHT_FALLBACKS = [
  'Tonight, the dark settles in.',
  'Tonight, the streets go quiet.',
  'Tonight, the hour turns slow.',
  'Tonight, the world keeps moving.',
  'Tonight, the night opens wide.',
  'Tonight, something waits outside.',
]
// keep the Tonight line to one short, COMPLETE fragment: first sentence only, no
// more than five words after "Tonight,". Crucially, never truncate mid-phrase —
// if it runs long, swap in a whole fallback rather than leave a dangling cut.
function clampTonight(s) {
  const first = (s || '').split(/(?<=[.!?])\s/)[0].trim().replace(/[.!?]+$/, '')
  const words = first.split(/\s+/).filter(Boolean)
  if (/^tonight\b/i.test(first) && words.length >= 3 && words.length <= 6) return words.join(' ') + '.'
  return randomTonight()
}
// a complete Tonight line, for when the oracle is silent (no key, an error, or a
// dropped field) — so the reading is never the bare label "Tonight" alone
function randomTonight() {
  return TONIGHT_FALLBACKS[Math.floor(Math.random() * TONIGHT_FALLBACKS.length)]
}

export default function DeparturePanel({ onDepart, apiKey, fill = 'almanac' }) {
  const world = useWorld()
  const [invite, setInvite] = useState(() => randomInvite(world.timeOfDay))
  const [tagline, setTagline] = useState(null)
  const [reading, setReading] = useState(null)
  const [loading, setLoading] = useState(true)

  // Runs synchronously before the browser paints — prevents any flash
  // of previous content regardless of how the component was re-entered.
  useLayoutEffect(() => {
    setInvite(randomInvite(world.timeOfDay))
    setTagline(null)
    setReading(null)
    setLoading(true)
  }, [world.timeOfDay])

  // ask the oracle once per setting, not once per clock tick (see settingKey)
  const ctx = { timeOfDay: world.timeOfDay, season: world.season, weather: world.weather, moon: world.moon, coords: world.coords, biome: world.biome, moments: world.moments }
  const key = settingKey(ctx)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  useEffect(() => {
    if (!apiKey) {
      setTagline(randomFallback())
      if (fill === 'tonight') setReading(randomTonight())
      setLoading(false)
      return
    }
    let cancelled = false
    fetchThreshold(apiKey, ctxRef.current, fill)
      .then(({ invite, tagline, reading }) => { if (!cancelled) { setInvite(invite); setTagline(tagline); setReading(reading) } })
      .catch(() => { if (!cancelled) { setTagline(randomFallback()); if (fill === 'tonight') setReading(randomTonight()) } })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [apiKey, fill, key])

  const moments = world.moments || []

  return (
    <div className="tg-threshold">
      <ThresholdFill mode={fill} reading={reading} />
      <span className="tg-threshold-gap" aria-hidden="true" />
      <div className="tg-call">
      <h1 className="tg-invite">{invite}</h1>
      {loading ? <LoadingLine /> : <p className="tg-tagline">{tagline}</p>}
      {moments.length > 0 && (
        <p className="tg-moment">
          <span className="tg-moment-label">today’s moment</span>{' '}
          {moments.map((m, i) => (
            <span key={m.key}>{i > 0 ? ' · ' : ''}<span style={{ color: momentColor(m.key) }}>{m.name}</span></span>
          ))}
        </p>
      )}
      <button type="button" className="tg-primary" onClick={onDepart}>Head outside</button>
      </div>
    </div>
  )
}
