import { TierSigil, tierMeta, formatWalk } from './tiers.jsx'
import { getTimeOfDay } from './context.js'

// The find, as the card shows it: its rarity as a sigil and a quiet word, the
// name as the heading, then the words at reading size. Used for the walk just
// finished (ResultPanel) and for a kept find re-read from the Reliquary.
function Find({ walk, eyebrow, children }) {
  const { tier, discovery } = walk
  const meta = tierMeta(tier)
  return (
    <div className="tg-find">
      <p className="tg-find-eyebrow tg-reveal" style={{ '--tg-delay': '0ms' }}>
        <TierSigil tier={tier} />
        <span className="tg-find-tier" style={meta.color ? { color: meta.color } : undefined}>{meta.label}</span>
        <span className="tg-find-dot" aria-hidden="true">·</span>
        <span>{eyebrow}</span>
      </p>
      <h1 className="tg-find-name tg-reveal" style={{ '--tg-delay': '180ms' }}>{discovery.name}</h1>
      <p className="tg-find-desc tg-reveal" style={{ '--tg-delay': '420ms' }}>{discovery.description}</p>
      <div className="tg-reveal" style={{ '--tg-delay': '640ms' }}>{children}</div>
    </div>
  )
}

export default function ResultPanel({ lastWalk, onGoBack }) {
  const { durationMinutes, isStatic, apiAttempted } = lastWalk
  return (
    <div role="status" aria-live="polite">
      <Find walk={lastWalk} eyebrow={`a ${formatWalk(durationMinutes)} walk`}>
        {isStatic && apiAttempted && (
          <p className="tg-footnote">The oracle was silent this time, so this find came from the old book.</p>
        )}
        <button type="button" className="tg-primary" onClick={onGoBack}>Step inside</button>
      </Find>
    </div>
  )
}

function longDate(ts) {
  return new Date(ts).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
function clock(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

// sky.weather holds weatherWord()'s short words
const WEATHER_PHRASE = {
  clear: 'under a clear sky', 'a few clouds': 'under a few clouds', overcast: 'under grey cloud',
  fog: 'in fog', rain: 'in the rain', snow: 'in snow', storms: 'in a storm',
}

// "kept under a waning gibbous moon, in rain, in the city, at dusk" — whatever of
// the sky was recorded with the find (older finds carry less, or none)
export function skyLine(walk) {
  const sky = walk.sky || {}
  const parts = []
  const tod = sky.tod || getTimeOfDay(new Date(walk.ts))
  if (tod) parts.push(tod === 'day' ? 'by day' : tod === 'night' ? 'at night' : `at ${tod}`)
  if (sky.weather) parts.push(WEATHER_PHRASE[sky.weather] || `in ${sky.weather}`)
  if (sky.biome) parts.push(sky.biome === 'city' ? 'in the city' : sky.biome === 'coast' ? 'by the sea' : sky.biome === 'mountain' ? 'in the mountains' : sky.biome === 'forest' ? 'among trees' : 'on open ground')
  if (sky.moon && tod !== 'day') parts.push(`with a ${/moon$/.test(sky.moon) ? sky.moon : `${sky.moon} moon`} overhead`)
  return parts.length ? `Found ${parts.join(', ')}.` : null
}

// A kept find, re-read from the Reliquary on the card's face.
export function RelicPanel({ walk, index, total, onPrev, onNext, onClose }) {
  const sky = skyLine(walk)
  return (
    <div className="tg-relic-read">
      <Find walk={walk} eyebrow={formatWalk(walk.durationMinutes)}>
        <p className="tg-relic-when">{longDate(walk.ts)}, {clock(walk.ts)}{sky ? <><br />{sky}</> : null}</p>
        <div className="tg-relic-nav">
          <button type="button" className="tg-ghost" onClick={onNext} disabled={index >= total - 1} aria-label="Older find">‹ Older</button>
          <span className="tg-relic-count" aria-live="polite">{index + 1} of {total}</span>
          <button type="button" className="tg-ghost" onClick={onPrev} disabled={index <= 0} aria-label="Newer find">Newer ›</button>
        </div>
        <button type="button" className="tg-primary" onClick={onClose}>Back to the Reliquary</button>
      </Find>
    </div>
  )
}
