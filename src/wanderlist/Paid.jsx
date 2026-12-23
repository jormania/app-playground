import { useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { CheckIcon, CoinIcon } from './icons.jsx'
import { formatHuman } from './dates.js'
import { splitPlace } from './sections.js'
import { isFree, toReview } from './stats.js'

const two = (n) => Math.round(n * 100) / 100

/** "160 lei", or "nothing" for what cost you nothing. */
export const paidWords = (n) => (Number(n) === 0 ? 'nothing' : `${two(Number(n))} lei`)

/** What was typed, as a sum: null while empty, undefined if it isn't one. */
function sumOf(text) {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? two(n) : undefined
}

/** The total you spent, whoever it was for: so many tickets at the listed price, nothing, or any sum. */
function PaidFields({ cost, value, onChange }) {
  const price = Number(cost) || 0
  const picks = [
    ...(price > 0 ? [1, 2, 3].map((n) => ({ sum: two(n * price), label: `${n} ticket${n === 1 ? '' : 's'} · ${two(n * price)} lei` })) : []),
    { sum: 0, label: 'Nothing' },
  ]
  const now = sumOf(value)
  return (
    <>
      <div className="new-days" role="group" aria-label="What you paid">
        {picks.map(({ sum, label }) => (
          <button key={sum} type="button" className="ct-chip" aria-pressed={now === sum} onClick={() => onChange(String(sum))}>{label}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="paid-sum"><CoinIcon /> Paid in all <span className="opt">— in lei</span></label>
        <input id="paid-sum" type="text" inputMode="decimal" autoComplete="off" value={value} placeholder="e.g. 160" onChange={(e) => onChange(e.target.value)}
          aria-invalid={now === undefined ? true : undefined} aria-describedby={now === undefined ? 'paid-err' : undefined} />
        {now === undefined && <p className="field-error" id="paid-err">A number of lei, 0 or more.</p>}
      </div>
    </>
  )
}

/** Opened from the Paid line on an item's page. Emptied and saved, it goes back to not noted. */
export function PaidSheet({ entry, onSave, onCancel }) {
  const [value, setValue] = useState(entry.paid != null ? String(entry.paid) : '')
  const sum = sumOf(value)
  return (
    <Modal title="What you paid" onClose={onCancel}>
      <form onSubmit={(e) => { e.preventDefault(); if (sum !== undefined) onSave(sum) }}>
        <p className="plan-name">{entry.name || 'Untitled'}</p>
        <PaidFields cost={entry.cost} value={value} onChange={setValue} />
        <div className="btn-row">
          <button type="submit" className="btn primary" disabled={sum === undefined}>Save</button>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * What you marked attended with nothing noted, one after another: did you go, and what did it cost you. The
 * ones with a price come first. Attended is what each says already; until 2026-12-24 it was also the only
 * way to clear something you never went to, so it is asked and not assumed.
 */
export function ReviewSheet({ entries, onSave, onClose }) {
  const [queue, setQueue] = useState(() => toReview(entries))
  const [at, setAt] = useState(0)
  const [skipped, setSkipped] = useState(false)
  const [value, setValue] = useState('')
  const [failed, setFailed] = useState('')
  const top = useRef(null)
  const entry = queue[at]
  const sum = sumOf(value)
  const next = () => { setAt(at + 1); setSkipped(false); setValue(''); top.current?.focus() }

  function save(e) {
    e.preventDefault()
    if (sum === undefined || (!skipped && sum === null)) return
    setFailed('')
    onSave(entry, { ...(skipped ? { attended: false, skipped: true } : {}), ...(sum === null ? {} : { paid: sum }) }).then((ok) => {
      if (ok) return
      setFailed(entry.name || 'Untitled')
      setQueue((q) => [...q, entry])
    })
    next()
  }

  return (
    <Modal title="Did you go?" onClose={onClose}>
      <form onSubmit={save}>
        <p className="review-at" ref={top} tabIndex={-1} aria-live="polite">{entry ? `${at + 1} of ${queue.length}` : queue.length ? 'That was the last one.' : 'Nothing left to go through.'}</p>
        {failed && <p className="field-error" role="alert">“{failed}” was not saved. It comes round again at the end.</p>}
        {entry && (
          <>
            <p className="plan-name">{entry.name || 'Untitled'}</p>
            <p className="review-when">{[entry.plannedDate && formatHuman(entry.plannedDate), splitPlace(entry.place)?.name].filter(Boolean).join(' · ') || 'No date'}</p>
            <div className="review-did" role="group" aria-label="Did you go?">
              <button type="button" className={`ct-btn${skipped ? '' : ' ct-btn--on'}`} aria-pressed={!skipped} onClick={() => setSkipped(false)}>{!skipped && <CheckIcon />} Attended</button>
              <button type="button" className={`ct-btn${skipped ? ' ct-btn--on' : ''}`} aria-pressed={skipped} onClick={() => setSkipped(true)}>{skipped && <CheckIcon />} Skipped</button>
            </div>
            <PaidFields key={entry.id} cost={isFree(entry) ? null : entry.cost} value={value} onChange={setValue} />
          </>
        )}
        <div className="btn-row">
          {entry ? (
            <>
              <button type="submit" className="btn primary" disabled={sum === undefined || (!skipped && sum === null)}>Save and next</button>
              <button type="button" className="btn" onClick={next}>Later</button>
            </>
          ) : <button type="button" className="btn primary" onClick={onClose}>Close</button>}
        </div>
      </form>
    </Modal>
  )
}
