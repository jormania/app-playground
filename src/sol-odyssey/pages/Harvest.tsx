import { useState } from 'react'
import { ArrowRight, Loader2, Sprout } from 'lucide-react'
import { Button } from '../components/Button'
import { Textarea } from '../components/Textarea'
import { Notice } from '../components/Notice'
import { Modal } from '../components/Modal'
import { SupportingNote } from '../components/SupportingNote'
import { CompanionHint, CompanionPanel } from '../components/CompanionPanel'
import { BuddyEmailButton } from '../components/BuddyEmailButton'
import { harvestBuddyMail } from '../lib/buddyMail'
import { Loading, PageHead, Part } from '../components/Page'
import { Sky } from '../components/Sky'
import { StarChart } from '../components/StarChart'
import { useCheckins } from '../lib/useCheckins'
import { useSettings } from '../lib/settingsContext'
import { isConfigured, companionActive } from '../lib/settings'
import { useActiveOdysseys, useHarvestOdyssey } from '../lib/useActiveOdysseys'
import { OUTCOME_OPTIONS, statusForOutcome, type Outcome } from '../lib/harvest'
import { buildHarvestCompanionPrompt } from '../lib/companion'
import { CYCLE_DAYS, computeDayIndex, dayReached } from '../lib/charter'

export function HarvestPage({ navigate }: { navigate: (to: string) => void }) {
  const { settings } = useSettings()
  const active = useActiveOdysseys()
  const odyssey = active.data?.[0]
  const harvest = useHarvestOdyssey()
  // The chart outlives the active Odyssey: after harvest it's read by the harvested one's id.
  const checkins = useCheckins(harvest.data?.id ?? odyssey?.id)
  const reached = odyssey?.startDate ? dayReached(odyssey.startDate) : CYCLE_DAYS
  const early = reached < CYCLE_DAYS

  const [verdict, setVerdict] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [passItOn, setPassItOn] = useState('')

  if (!isConfigured(settings)) {
    return <Notice title="Connect Notion first" body="Add your token and database links in Settings." actionLabel="Open Settings" onAction={() => navigate('/settings')} />
  }
  if (active.isPending) return <Loading />
  if (!odyssey && !harvest.isSuccess) {
    return <Notice title="No Odyssey to harvest" body="Harvest closes out an active Odyssey. Start one first." actionLabel="Start an Odyssey" onAction={() => navigate('/charter')} />
  }

  // ── After harvest: the handover ──
  if (harvest.isSuccess) {
    const chosen = harvest.data
    const chosenReached = chosen.startDate ? dayReached(chosen.startDate) : CYCLE_DAYS
    const chosenEarly = chosenReached < CYCLE_DAYS
    // Each outcome gets its own note — all three are valued, and each is different.
    const outcomeNote =
      chosen.status === 'Completed' ? 'harvestGrow' : chosen.status === 'Retired' ? 'harvestRetire' : 'harvestKeep'
    return (
      <div className="so-page">
        <PageHead
          label={`Harvested · ${chosen.status} · ${chosenEarly ? `day ${chosenReached} of ${CYCLE_DAYS}, early` : `full ${CYCLE_DAYS} days`}`}
          title={chosen.title}
        />
        <Sky bare>
          {chosen.startDate && (
            <StarChart startISO={chosen.startDate} records={checkins.data ?? []} todayIndex={computeDayIndex(chosen.startDate)} />
          )}
          <h3 className="so-tiny" data-length="medium">
            {chosenEarly ? 'You descend early, with a method, not just a habit' : 'You descend with a method, not just a habit'}
          </h3>
          <div className="so-lede">
            {(chosen.status === 'Maintenance'
              ? 'Kept at its tiny floor as maintenance — installed, low-effort, alive. It no longer counts as your active Odyssey, so you’re free to begin the next.'
              : chosen.status === 'Retired'
                ? 'Retired — it served its purpose, taught you what it had to, and you let it go cleanly. The way is clear for the next Odyssey.'
                : 'Completed — these six weeks did their work. Carry the behaviour forward, larger, in the next Odyssey.') +
            (chosenEarly ? ` You closed it at day ${chosenReached} of ${CYCLE_DAYS}, before the full cycle — that’s still a real, deliberate choice.` : '')}
          </div>
        </Sky>
        <SupportingNote note={outcomeNote} />
        <SupportingNote note="compounding" />
        <Textarea
          label="Something to pass on (optional)"
          hint="One line for whoever's running their own Odyssey next. Not saved — it only travels in the note you send now."
          rows={2}
          value={passItOn}
          onChange={(e) => setPassItOn(e.target.value)}
        />
        <div className="so-row">
          <BuddyEmailButton
            email={harvestBuddyMail(settings.buddyName, settings.userName, chosen, passItOn)}
            navigate={navigate}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => navigate('/charter')}>
            <Sprout size={18} aria-hidden />
            Begin your next Odyssey
          </Button>
          <Button variant="ghost" onClick={() => navigate('/')}>
            Back home
          </Button>
        </div>
      </div>
    )
  }

  function submit() {
    if (!odyssey || !outcome) return
    harvest.mutate({ odysseyId: odyssey.id, outcome, verdict }, { onSuccess: () => window.scrollTo(0, 0) })
  }

  return (
    <div className="so-page">
      <PageHead label="Harvest" title="Name what installed. Choose what’s next.">
        {odyssey?.identity ? `You set out as someone who ${odyssey.identity.trim()}` : undefined}
      </PageHead>
      {odyssey?.startDate && (
        <Sky bare>
          <StarChart startISO={odyssey.startDate} records={checkins.data ?? []} todayIndex={computeDayIndex(odyssey.startDate)} />
        </Sky>
      )}

      <Part n={1} title="Name what installed">
        <Textarea
          label="What does the behaviour feel like now — automatic, half-there, still effortful?"
          required
          rows={3}
          value={verdict}
          onChange={(e) => setVerdict(e.target.value)}
        />
        <SupportingNote note="harvest" />
      </Part>

      {/* Optional reflective companion on what installed — appears once you've written the verdict. */}
      {odyssey && companionActive(settings) &&
        (verdict.trim() ? (
          <CompanionPanel prompt={buildHarvestCompanionPrompt(odyssey, verdict)} />
        ) : (
          <CompanionHint>Write what installed above, then your companion can reflect on it with you.</CompanionHint>
        ))}

      <Part n={2} title="Keep · Grow · Retire">
        <div className="so-options" role="group" aria-label="What happens to it now">
          {OUTCOME_OPTIONS.map((opt) => (
            <button key={opt.value} type="button" aria-pressed={outcome === opt.value} onClick={() => setOutcome(opt.value)}>
              <span className="mark" aria-hidden />
              <b>{opt.title}</b>
              <span>
                {opt.description} It becomes <em>{statusForOutcome(opt.value)}</em> in Notion.
              </span>
            </button>
          ))}
        </div>
        <SupportingNote note="keepGrowRetire" />
      </Part>

      <div className="so-row">
        <Button onClick={() => setConfirming(true)} disabled={!outcome || !verdict.trim() || harvest.isPending}>
          {harvest.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ArrowRight size={18} aria-hidden />}
          Harvest this Odyssey
        </Button>
        <Button variant="ghost" onClick={() => navigate('/overview')}>
          Not yet
        </Button>
      </div>

      {harvest.isError && <p role="alert" className="so-alert">{harvest.error.message}</p>}

      <Modal open={confirming} onClose={() => setConfirming(false)} title="Close out this Odyssey?">
        <p className="font-sans text-sm text-text-primary">
          This sets <strong>{odyssey?.title}</strong> to{' '}
          <strong>{outcome ? statusForOutcome(outcome) : ''}</strong> and ends the active cycle. It
          can’t be undone in the app.
        </p>
        {early && (
          <p className="mt-2 font-sans text-sm text-text-secondary">
            You’re at day {reached} of {CYCLE_DAYS} — this closes it before the full cycle, not at Day{' '}
            {CYCLE_DAYS}.
          </p>
        )}
        <div className="mt-4 flex items-center gap-3">
          <Button
            onClick={() => {
              setConfirming(false)
              submit()
            }}
          >
            Yes, harvest
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </div>
  )
}
