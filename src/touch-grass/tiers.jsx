import { starPath } from './Sparkle.jsx'

// The four rarities. `color` is the tier's ink over the painted face of the card;
// `ink` is a deeper version that keeps its contrast on the parchment back.
// Common carries no colour of its own: it is the everyday.
export const TIERS = {
  common:    { label: 'Common',    color: null,      ink: null },
  uncommon:  { label: 'Uncommon',  color: '#5cc4d2', ink: '#1d6f7a' },
  rare:      { label: 'Rare',      color: '#e0b04a', ink: '#80590f' },
  legendary: { label: 'Legendary', color: '#d17ef0', ink: '#7a2f98' },
}

export function tierMeta(tier) {
  return TIERS[tier] || TIERS.common
}

// rarity rises with the star's points: a seed for common, then 4-, 6- and
// 8-pointed stars
const STAR = {
  uncommon:  starPath(4, 6.6, 2.0),
  rare:      starPath(6, 6.9, 2.7),
  legendary: starPath(8, 7.0, 2.7),
}

// `on`: 'face' (the painted card) or 'back' (parchment) — picks the readable colour
export function TierSigil({ tier, on = 'face', className = 'tg-sigil' }) {
  const meta = tierMeta(tier)
  const color = (on === 'back' ? meta.ink : meta.color) || (on === 'back' ? '#6d5a3f' : '#d6dac9')
  const d = STAR[tier]
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden="true">
      {d ? <path d={d} fill={color} /> : <circle cx="8" cy="8" r="2.3" fill={color} />}
    </svg>
  )
}

export function formatWalk(minutes) {
  if (!(minutes >= 1)) return 'under a minute'
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}
