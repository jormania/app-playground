import CardScene from './CardScene.jsx'

// The Keeper — a golden key whose bow is a little radiant sun, in the same
// gold/amber language as the Tonight-sky glyphs.
function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <radialGradient id="tg-key-bow" cx="40%" cy="36%" r="72%">
          <stop offset="0" stopColor="#ffe9ad" />
          <stop offset="0.6" stopColor="#f0b429" />
          <stop offset="1" stopColor="#c89a2c" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="7" r="4.6" fill="none" stroke="url(#tg-key-bow)" strokeWidth="2.3" />
      <circle cx="12" cy="7" r="1.5" fill="#ffe9ad" />
      <g stroke="#e7c24a" strokeWidth="2.2" strokeLinecap="round">
        <line x1="12" y1="11.6" x2="12" y2="20" />
        <line x1="12" y1="16.4" x2="15.6" y2="16.4" />
        <line x1="12" y1="19.2" x2="14.4" y2="19.2" />
      </g>
    </svg>
  )
}

// The Reliquary — a single tarot card tilted at an angle, drawn as a clean gold
// outline with empty (transparent) space inside, so it reads at a glance.
function ReliquaryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="7.4" y="3.6" width="9.2" height="16.8" rx="2"
        fill="none" stroke="#e7c24a" strokeWidth="2.2"
        transform="rotate(-15 12 12)" />
    </svg>
  )
}

// face: 'front' (default) — the painted card: the scene, a reading scrim, and the
//        panel floating over the lower art (fill = the whole card, for a long read)
//       'back' — the card turned over: parchment and ink, for the things you
//        manage (the Keeper, the Chorus, the Reliquary's ledger). No scene, the
//        name sits at the top as the screen's heading, and the panel owns the rest.
export default function TarotCard({ title, face = 'front', showSigns = true, motionOn = true, fill = false, onSettings, onReliquary, children }) {
  if (face === 'back') {
    return (
      <div className="tg-card is-back">
        <div className="tg-card-inner">
          <h1 className="tg-card-banner tg-back-title">{title}</h1>
          <div className="tg-card-back" key={title}>{children}</div>
        </div>
      </div>
    )
  }
  const contentClass = fill ? 'tg-card-content tg-full' : 'tg-card-content'
  return (
    <div className="tg-card">
      <div className="tg-card-inner">
        <div className="tg-card-scene">
          <CardScene showSigns={showSigns} motionOn={motionOn} />
        </div>
        <div className="tg-readscrim" />
        <div className={contentClass} key={title}>{children}</div>
        <div className="tg-card-banner">{title}</div>
        {onReliquary && (
          <button type="button" className="tg-card-corner tg-card-lens" onClick={onReliquary} title="The Reliquary — your finds" aria-label="The Reliquary — your finds">
            <ReliquaryIcon />
          </button>
        )}
        {onSettings && (
          <button type="button" className="tg-card-corner tg-card-key" onClick={onSettings} title="The Keeper — settings" aria-label="The Keeper — settings">
            <KeyIcon />
          </button>
        )}
      </div>
    </div>
  )
}
