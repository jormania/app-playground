import type { ReactNode } from 'react'
import { cx } from '../lib/cx'
import styles from './ChoiceChips.module.css'

export interface ChoiceChipOption<V extends string = string> {
  value: V
  label: ReactNode
  /** One line saying what this choice means, shown under the row while it is chosen (single choice only). */
  hint?: ReactNode
}

interface Common<V extends string> {
  options: ChoiceChipOption<V>[]
  /** The row's accessible name: required, since chips say a choice, not what is being chosen. */
  label: string
  disabled?: boolean
  className?: string
}

export type ChoiceChipsProps<V extends string = string> = Common<V> & (
  | { mode: 'one'; value: V; onChange: (value: V) => void }
  | { mode: 'many'; value: V[]; onChange: (value: V[]) => void }
)

/**
 * A wrapping row of pill-shaped choices. `one` is a radio group (exactly one chosen, the chosen
 * option's hint said beneath); `many` is a row of toggles (any number, each pressed or not).
 * Where SegmentedControl is a compact track of a few short options, chips wrap, so they hold
 * longer words and more of them.
 */
export function ChoiceChips<V extends string = string>(props: ChoiceChipsProps<V>) {
  const { options, label, disabled = false, className } = props
  const chosen = (v: V) => (props.mode === 'one' ? props.value === v : props.value.includes(v))
  const pick = (v: V) => {
    if (props.mode === 'one') props.onChange(v)
    else props.onChange(props.value.includes(v) ? props.value.filter((x) => x !== v) : [...props.value, v])
  }
  const hint = props.mode === 'one' ? options.find((o) => o.value === props.value)?.hint : undefined
  return (
    <div className={cx(styles.choice, className)}>
      <div className={styles.row} role={props.mode === 'one' ? 'radiogroup' : 'group'} aria-label={label} aria-disabled={disabled || undefined}>
        {options.map((o) => {
          const on = chosen(o.value)
          return (
            <button
              key={o.value}
              type="button"
              {...(props.mode === 'one' ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on })}
              disabled={disabled}
              className={cx(styles.chip, on && styles.on)}
              onClick={() => pick(o.value)}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  )
}
