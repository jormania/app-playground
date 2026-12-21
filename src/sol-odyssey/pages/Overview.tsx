import { useActiveOdysseys } from '../lib/useActiveOdysseys'
import { useNextOdysseyNumber } from '../lib/useNextOdysseyNumber'
import { usePlanningOdyssey } from '../lib/usePlanningOdyssey'
import { useSettings } from '../lib/settingsContext'
import { computeDayIndex, CYCLE_DAYS, identitySentence } from '../lib/charter'
import { isConfigured } from '../lib/settings'
import { Notice } from '../components/Notice'
import { Button } from '../components/Button'
import { CourseScale, Entry, Ledger, Loading, PageHead, Part } from '../components/Page'
import { Legs } from '../components/Leg'
import { longDate } from '../lib/dates'
import { PlannedOdysseyCard, PlannedOdysseyStrip } from '../components/PlannedOdyssey'
import { CommitmentCard } from '../components/CommitmentCard'
import { Pencil, Sprout } from 'lucide-react'
import type { OdysseyDetail } from '../lib/notion'

/** The charter once an Odyssey is Active: what was agreed, what each week is for, the safety line,
 *  and the way to close it out. */
export function OverviewPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const active = useActiveOdysseys()
  const history = useNextOdysseyNumber()
  const planning = usePlanningOdyssey()
  const draft = planning.data ?? null

  if (!isConfigured(settings)) {
    return (
      <Notice
        title="Connect Notion first"
        body="Add your token and database links so Sol Odyssey can hold your Odyssey."
        actionLabel="Open Settings"
        onAction={() => navigate('/settings')}
      />
    )
  }
  if (active.isPending) {
    return <Loading />
  }
  if (active.isError) {
    return (
      <Notice title="Couldn’t load your Odyssey" body={active.error.message} actionLabel="Open Settings" onAction={() => navigate('/settings')} />
    )
  }
  if (!active.data || active.data.length === 0) {
    // A draft is prepared but nothing is running → the planned Odyssey is the focus here.
    if (draft) return <PlannedOdysseyCard draft={draft} navigate={navigate} />
    const hasPrior = history.data?.hasPrior ?? false
    const nextNumber = history.data?.nextNumber ?? 1
    return (
      <Notice
        title="No Odyssey under way"
        body={
          hasPrior
            ? 'Your last Odyssey is closed out. Begin the next when you’re ready.'
            : 'When you’re ready, write a charter and begin your first six-week Odyssey.'
        }
        actionLabel={hasPrior ? `Begin Odyssey ${nextNumber}` : 'Start your first Odyssey'}
        onAction={() => navigate('/charter')}
      />
    )
  }

  return <OdysseyReadout odyssey={active.data[0]} navigate={navigate} draft={draft} />
}

function OdysseyReadout({
  odyssey,
  navigate,
  draft,
}: {
  odyssey: OdysseyDetail
  navigate: (to: string) => void
  draft: OdysseyDetail | null
}) {
  const day = odyssey.startDate ? computeDayIndex(odyssey.startDate) : null
  const daysOut = day == null ? 0 : 1 - day
  const dayLabel =
    day == null
      ? undefined
      : day < 1
        ? `Starts in ${daysOut} day${daysOut === 1 ? '' : 's'}`
        : `Day ${Math.min(day, CYCLE_DAYS)} of ${CYCLE_DAYS}`
  const notStarted = day != null && day < 1

  return (
    <div className="so-page">
      <div>
        <PageHead label={dayLabel} title={odyssey.title} />
        {odyssey.identity && <p className="so-identity">{identitySentence(odyssey.identity)}</p>}
      </div>
      {day != null && <CourseScale day={day} />}

      <Part title="The charter">
        <Ledger>
          <Entry label="Tiny version" value={odyssey.tinyVersion} />
          <Entry label="Anchor" value={odyssey.anchor} />
          <Entry label="If-then" value={odyssey.ifThen} />
          <Entry label="Paired with" value={odyssey.pairing} />
          <Entry label="Daily success" value={odyssey.dailySuccess} />
          <Entry label="The picture" value={odyssey.outcomePicture} />
          <Entry label="Why it matters" value={odyssey.whyValue} />
          {odyssey.startDate && (
            <Entry label="Runs" value={`${longDate(odyssey.startDate)} to ${longDate(odyssey.endDate)}`} />
          )}
        </Ledger>
        {notStarted && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/charter/edit')}>
            <Pencil size={16} aria-hidden />
            Edit before Day 1
          </Button>
        )}
      </Part>

      <Part title="The six weeks">
        <Legs day={day ?? 0} />
      </Part>

      <CommitmentCard odyssey={odyssey} cycleActive={day != null && day >= 1} />

      {/* One clearly-labelled close-out — the same Harvest flow in every phase. */}
      <Part title="Harvest">
        <p className="so-say">
          When you’re ready to close out, name what installed, then keep, grow or retire it.
        </p>
        <Button variant={day != null && day >= CYCLE_DAYS ? 'primary' : 'secondary'} onClick={() => navigate('/harvest')} className="mt-4">
          <Sprout size={18} aria-hidden />
          Harvest this Odyssey
        </Button>
      </Part>

      {draft && <PlannedOdysseyStrip draft={draft} navigate={navigate} />}
    </div>
  )
}
