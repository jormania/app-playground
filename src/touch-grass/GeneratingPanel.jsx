import LoadingLine from './LoadingLine.jsx'
import { TierSigil, tierMeta } from './tiers.jsx'

// The Omen: the rarity is rolled the moment you step back, so the card names it
// while the find itself is still being written. Common says nothing of itself.
export default function GeneratingPanel({ tier }) {
  const meta = tierMeta(tier)
  const named = tier && tier !== 'common'
  return (
    <div role="status" aria-live="polite">
      {named && (
        <p className="tg-find-eyebrow">
          <TierSigil tier={tier} />
          <span className="tg-find-tier" style={{ color: meta.color }}>{meta.label}</span>
        </p>
      )}
      <h1>Divining your find…</h1>
      <LoadingLine />
      <p className="tg-footnote">The card is turning. This takes a few seconds.</p>
    </div>
  )
}
