import type { ReactNode } from 'react'
import { ChoiceChips, ChoiceGroup } from '../../ds'
import { CharCount, MAX_ASK } from './common'
import { Dictated } from './Dictated'
import { chipsIn, withChips } from './chipWords'
import s from '../styles/editorial.module.css'

export interface AskStart {
  value: string
  label: string
}

/**
 * The one way to ask the curator for music from Where next (25 December 2026): a line typed or spoken, the
 * "Start from" chips that add their words to it, whatever choices the ask has of its own, then its button(s).
 * More of this theme, A different direction and A sitting for tonight are each this form, so they read alike.
 * A form, so Enter asks.
 */
export function AskForm({
  id,
  label,
  speakLabel,
  placeholder,
  value,
  onChange,
  starts,
  startsLabel = 'Start from',
  onStarts,
  disabled = false,
  onSubmit,
  children,
}: {
  id: string
  /** What the line asks, for a screen reader (the field shows only its placeholder). */
  label: string
  speakLabel: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  /** The chips that add their words to the line; none, no chips. */
  starts?: AskStart[]
  startsLabel?: string
  /** In place of the plain add-or-take-away, when choosing a chip does more (the sitting's "like this one"). */
  onStarts?: (chosen: string[]) => void
  disabled?: boolean
  onSubmit: () => void
  /** The ask's own choices, then its button or buttons. */
  children: ReactNode
}) {
  const words = (starts ?? []).map((o) => o.value)
  return (
    <form className={s.cardForm} onSubmit={(e) => { e.preventDefault(); onSubmit() }}>
      <label className={s.visuallyHidden} htmlFor={id}>{label}</label>
      <Dictated value={value} onChange={onChange} max={MAX_ASK} disabled={disabled} label={speakLabel}>
        <input id={id} className={s.input} maxLength={MAX_ASK} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value.slice(0, MAX_ASK))} disabled={disabled} />
      </Dictated>
      <CharCount value={value} />
      {starts && starts.length > 0 && (
        <ChoiceGroup heading="Start from" description="Each adds its words to yours; tap again to take them away.">
          <ChoiceChips
            mode="many"
            label={startsLabel}
            options={starts}
            value={chipsIn(value, words)}
            onChange={(chosen) => (onStarts ? onStarts(chosen) : onChange(withChips(value, words, chosen).slice(0, MAX_ASK)))}
            disabled={disabled}
          />
        </ChoiceGroup>
      )}
      {children}
    </form>
  )
}
