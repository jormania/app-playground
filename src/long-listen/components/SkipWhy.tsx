import { useRef, useState } from 'react'
import type { Feedback, ListeningEvent } from '../domain/types'
import { latestFeedback } from '../domain/listening'
import { SKIP_REASONS, skipReason } from '../domain/skips'
import { useServices } from '../app/services'
import { messageOf } from './common'
import { ChoiceChips } from '../../ds'
import s from '../styles/editorial.module.css'

const KNEW = 'knew'

/**
 * "Why did you skip it?", in one tap that is never owed (24 December 2026). Asked where the skip is made, while the
 * reason is still in mind. One reason at a time; having known the work is separate, and may stand beside one. A lit
 * chip tapped again is taken back.
 */
export function SkipWhy({ workId, programmeId, ids, events, feedback, onSaid }: {
  workId: string
  programmeId?: string
  /** The recordings the work is read by here: the curator's, and its stand-in's. */
  ids: string[]
  events: ListeningEvent[]
  feedback: Feedback[]
  /** Told once a tap is kept. */
  onSaid?: () => void
}) {
  const { journey, bump, say } = useServices()
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const reason = skipReason(events, feedback, ids, workId)
  const known = Boolean(latestFeedback(feedback, workId).known)
  const lit = [...(reason ? [reason] : []), ...(known ? [KNEW] : [])]

  async function pick(next: string[]) {
    // A ref, since two taps in one frame both see the chips as they were before either was kept.
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      const tapped = next.find((v) => !lit.includes(v)) ?? lit.find((v) => !next.includes(v))
      if (tapped === KNEW) await journey.markKnown(workId, !known, programmeId)
      else {
        const to = SKIP_REASONS.find((r) => r.value === tapped && r.value !== reason)?.value
        await journey.saySkipped(workId, to, programmeId)
        // Read into taste with whatever else is said in this sitting; "Not tonight" isn't about taste.
        if (to && to !== 'not-tonight') journey.scheduleTasteReading(bump)
      }
      bump()
      onSaid?.()
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <div>
      <p className={s.feedbackQ}>Why did you skip it? <span className={s.faint}>If you like.</span></p>
      <ChoiceChips mode="many" label="Why did you skip it?" disabled={saving} options={[...SKIP_REASONS, { value: KNEW, label: 'I knew it already' }]} value={lit} onChange={(v) => void pick(v)} />
    </div>
  )
}
