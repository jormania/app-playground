import { useState } from 'react'
import { Loader2, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { Entry, Ledger, PageHead, Part } from './Page'
import { Modal } from './Modal'
import { SupportingNote } from './SupportingNote'
import { BuddyEmailButton } from './BuddyEmailButton'
import { useSettings } from '../lib/settingsContext'
import { kickoffBuddyMail } from '../lib/buddyMail'
import { computeDayIndex, identitySentence } from '../lib/charter'
import {
  useActivatePlanningOdyssey,
  useDiscardPlanningDraft,
} from '../lib/usePlanningOdyssey'
import { useNextOdysseyNumber } from '../lib/useNextOdysseyNumber'
import { parseDraftToCharter } from '../lib/charter'
import { longDate } from '../lib/dates'
import type { OdysseyDetail } from '../lib/notion'

/** How a draft's start date reads, and whether it's ready to begin now. */
function startState(draft: OdysseyDetail): { label: string; ready: boolean } {
  if (!draft.startDate) return { label: 'No start date set yet', ready: true }
  const day = computeDayIndex(draft.startDate)
  if (day >= 1) return { label: `Start date reached · ${longDate(draft.startDate)}`, ready: true }
  const days = 1 - day
  return { label: `${longDate(draft.startDate)} · in ${days} day${days === 1 ? '' : 's'}`, ready: false }
}

/** Full card for the "a draft is prepared and nothing is Active" state — the planned Odyssey is
 *  ready to edit, begin, or discard. */
export function PlannedOdysseyCard({
  draft,
  navigate,
}: {
  draft: OdysseyDetail
  navigate: (to: string) => void
}) {
  const { settings } = useSettings()
  const activate = useActivatePlanningOdyssey()
  const history = useNextOdysseyNumber()
  const nextNumber = history.data?.nextNumber
  const { label, ready } = startState(draft)

  function begin() {
    activate.mutate(
      { draftId: draft.id, draft: parseDraftToCharter(draft) },
      { onSuccess: () => navigate('/') },
    )
  }

  return (
    <div className="so-page">
      <div>
        <PageHead
          label="Planned · not yet begun"
          title={nextNumber ? `Odyssey ${nextNumber} — ${draft.title || 'Planned Odyssey'}` : draft.title || 'Planned Odyssey'}
        />
        {draft.identity && <p className="so-identity">{identitySentence(draft.identity)}</p>}
      </div>

      <Ledger>
        <Entry label="Tiny version" value={draft.tinyVersion} />
        <Entry label="Anchor" value={draft.anchor} />
        <Entry label="Daily success" value={draft.dailySuccess} />
        <Entry label="Departure" value={label} />
      </Ledger>

      <div className="so-row">
        <Button onClick={begin} disabled={activate.isPending}>
          {activate.isPending ? (
            <Loader2 size={18} className="animate-spin" aria-hidden />
          ) : (
            <Sparkles size={18} aria-hidden />
          )}
          {ready ? 'Ready — begin now' : 'Begin now'}
        </Button>
        <Button variant="secondary" onClick={() => navigate('/charter')} disabled={activate.isPending}>
          <Pencil size={18} aria-hidden />
          Continue editing
        </Button>
        <DiscardButton draftId={draft.id} />
      </div>

      {!ready && (
        <p className="so-note">
          You can begin before the start date — the daily loop will simply count down to Day 1.
        </p>
      )}

      <div className="so-row">
        <BuddyEmailButton email={kickoffBuddyMail(settings.buddyName, settings.userName, draft)} navigate={navigate} />
      </div>

      <SupportingNote note="plannedOdyssey" />

      {activate.isError && (
        <p role="alert" className="so-alert">
          {activate.error.message}
        </p>
      )}
    </div>
  )
}

/** Compact strip for the "an Odyssey is Active and a draft is lined up for next" state — edit or
 *  discard only; it can't be begun until the current Odyssey is harvested. */
export function PlannedOdysseyStrip({
  draft,
  navigate,
}: {
  draft: OdysseyDetail
  navigate: (to: string) => void
}) {
  const history = useNextOdysseyNumber()
  const nextNumber = history.data?.nextNumber
  return (
    <Part title="Next on the horizon" aside={nextNumber ? `Odyssey ${nextNumber}` : undefined}>
      <p className="so-bearing">{draft.title || 'A planned Odyssey'}</p>
      <p className="so-note mt-2">You can begin it once you harvest your current Odyssey.</p>
      <div className="so-row mt-4">
        <Button variant="secondary" onClick={() => navigate('/charter')}>
          <Pencil size={18} aria-hidden />
          Continue editing
        </Button>
        <DiscardButton draftId={draft.id} />
      </div>
    </Part>
  )
}

function DiscardButton({ draftId }: { draftId: string }) {
  const [open, setOpen] = useState(false)
  const discard = useDiscardPlanningDraft()

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)} disabled={discard.isPending}>
        <Trash2 size={18} aria-hidden />
        Discard
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Discard this planned Odyssey?">
        <p className="so-note">
          The draft moves to your Notion Trash (recoverable for 30 days). Nothing else is affected.
        </p>
        {discard.isError && (
          <p role="alert" className="so-alert mt-3">
            {discard.error.message}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={discard.isPending}>
            Keep it
          </Button>
          <Button
            onClick={() => discard.mutate(draftId, { onSuccess: () => setOpen(false) })}
            disabled={discard.isPending}
          >
            {discard.isPending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Trash2 size={18} aria-hidden />}
            Discard
          </Button>
        </div>
      </Modal>
    </>
  )
}
