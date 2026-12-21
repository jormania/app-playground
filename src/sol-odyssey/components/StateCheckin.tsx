import { useState } from 'react'
import { Wind } from 'lucide-react'
import { Choices } from './Page'
import { SupportingNote } from './SupportingNote'
import {
  STATE_WORDS,
  INTENSITY_LEVELS,
  closingLine,
  EMPTY_STATE_CHECKIN_SELECTION,
  type StateCheckinSelection,
  type StateWord,
  type Intensity,
} from '../lib/stateCheckin'

const WORDS = STATE_WORDS.map((w) => ({ value: w, label: w }))

/** A private, on-device-only moment before the daily check-in: name what's here, gauge it, then
 *  choose what you'd rather feel. No props, no persistence — local state only, gone on remount. */
export function StateCheckin() {
  const [selection, setSelection] = useState<StateCheckinSelection>(EMPTY_STATE_CHECKIN_SELECTION)
  const line = closingLine(selection)
  const hasAny = selection.named || selection.intensity || selection.desired

  return (
    <section className="so-private">
      <div>
        <h3>
          <Wind size={17} className="text-text-secondary" aria-hidden />
          A moment, first
        </h3>
        <p className="so-note mt-1">
          Before you log, thirty seconds to notice where you are — nothing here is saved.
        </p>
      </div>

      <div className="so-stack-tight">
        <p className="so-label">Name what’s here</p>
        <Choices<StateWord> label="Name what’s here" options={WORDS} value={selection.named} onChange={(v) => setSelection((s) => ({ ...s, named: v }))} />
      </div>

      <div className="so-stack-tight">
        <p className="so-label">How strong</p>
        <Choices<Intensity> label="How strong" options={INTENSITY_LEVELS} value={selection.intensity} onChange={(v) => setSelection((s) => ({ ...s, intensity: v }))} />
      </div>

      <p className="so-note">
        Take a slow breath. Notice it in your body too, without needing to change it yet.
      </p>

      <div className="so-stack-tight">
        <p className="so-label">Choose instead</p>
        <Choices<StateWord> label="Choose instead" options={WORDS} value={selection.desired} onChange={(v) => setSelection((s) => ({ ...s, desired: v }))} />
      </div>

      {line && <p className="so-bearing" role="status">{line}</p>}

      <div className="flex items-center justify-between gap-3">
        <span className="so-label">Not saved — just for now.</span>
        {hasAny && (
          <button type="button" onClick={() => setSelection(EMPTY_STATE_CHECKIN_SELECTION)} className="so-link min-h-[36px] text-sm">
            Clear
          </button>
        )}
      </div>

      <SupportingNote note="stateCheckin" />
    </section>
  )
}
