import { Fragment } from 'react'
import { Download } from 'lucide-react'
import { Button } from '../components/Button'
import { Notice } from '../components/Notice'
import { Entry, Ledger, Loading, PageHead, Part, StarRule } from '../components/Page'
import { Sky } from '../components/Sky'
import { journeyPoints } from '../lib/chart'
import { useSettings } from '../lib/settingsContext'
import { isConfigured } from '../lib/settings'
import { useOdysseyArchive } from '../lib/useOdysseyArchive'
import { isHarvested } from '../lib/harvest'
import { downloadSynopsis } from '../lib/exportSynopsis'
import { identitySentence } from '../lib/charter'
import type { OdysseyDetail } from '../lib/notion'

// The look-back. Identity-led — who you've become across the completed Odysseys, the method's real
// cargo. Purely qualitative: no dates, no streaks, no scores, no blame. A "Save as a page" export
// at the foot lets you take the same synopsis with you.
export function StatsPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const archive = useOdysseyArchive()

  if (!isConfigured(settings)) {
    return <Notice title="Connect Notion first" body="Add your token and database links in Settings." actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }
  if (archive.isPending) return <Loading />
  if (archive.isError) {
    return <Notice title="Couldn’t load your Odysseys" body={archive.error.message} actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }

  // Only completed (harvested) Odysseys — in-flight and not-yet-started ones are ignored here.
  const past = (archive.data ?? []).filter((o) => isHarvested(o.status))

  if (past.length === 0) {
    return (
      <div className="so-page">
        <StatHeader count={0} />
        <Notice
          titleAs="h3"
          title="Nothing here yet"
          body="When you complete your first Odyssey, who you became will gather here — the identity you grew, what you practised, and why it mattered."
        />
      </div>
    )
  }

  // Oldest first on the sky, so the line runs the way the journeys did.
  const inOrder = [...past].sort((a, b) => (a.number ?? 0) - (b.number ?? 0))

  return (
    <div className="so-page">
      <StatHeader count={past.length} />

      <Sky>
        <Journeys odysseys={inOrder} />
      </Sky>

      {past.map((o, i) => (
        <Fragment key={o.id}>
          {i > 0 && <StarRule />}
          <Journey odyssey={o} />
        </Fragment>
      ))}

      <Part title="A keepsake">
        <p className="so-say">A self-contained page of these journeys — yours to keep, print, or share.</p>
        <Button variant="secondary" className="mt-4" onClick={() => downloadSynopsis(past)}>
          <Download size={18} aria-hidden />
          Save as a page
        </Button>
      </Part>
    </div>
  )
}

function StatHeader({ count }: { count: number }) {
  return (
    <PageHead label="Looking back" title="Who you’ve become">
      {count > 0 ? `${count} ${count === 1 ? 'Odyssey' : 'Odysseys'} practised into being.` : undefined}
    </PageHead>
  )
}

/** A star for each completed Odyssey, joined in the order they were sailed. All the same size: it
 *  counts journeys and says nothing about how well they went. */
function Journeys({ odysseys }: { odysseys: OdysseyDetail[] }) {
  const pts = journeyPoints(odysseys.length)
  return (
    <svg className="so-journeys" viewBox="0 0 400 130" role="img" aria-label={`${odysseys.length} completed ${odysseys.length === 1 ? 'Odyssey' : 'Odysseys'}`}>
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeOpacity="0.55" />
      {pts.map((p, i) => (
        <g key={odysseys[i]!.id} transform={`translate(${p.x} ${p.y})`}>
          <path d="M0 -11 1.9 -1.9 11 0 1.9 1.9 0 11 -1.9 1.9 -11 0 -1.9 -1.9Z" fill="currentColor" />
          {odysseys.length <= 14 && (
            <text y={27} textAnchor="middle">
              {odysseys[i]!.number ?? i + 1}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

/** One completed Odyssey, identity first. */
function Journey({ odyssey }: { odyssey: OdysseyDetail }) {
  const identity = odyssey.identity.trim() ? identitySentence(odyssey.identity) : odyssey.behaviour.trim()
  return (
    <article className="so-journey">
      <p className="so-label">
        {odyssey.title}
        {odyssey.outcome && <span className="text-accent"> · {odyssey.outcome}</span>}
      </p>
      <h3>{identity}</h3>
      <Ledger>
        <Entry label="Practised" value={odyssey.tinyVersion || odyssey.behaviour} />
        <Entry label="Why it mattered" value={odyssey.whyValue} />
        <Entry label="Pictured" value={odyssey.outcomePicture} />
        <Entry label="What installed" value={odyssey.notes} />
      </Ledger>
    </article>
  )
}
