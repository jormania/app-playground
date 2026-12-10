import type { ReactNode } from 'react'
import { cx } from '../lib/cx'
import styles from './ChoiceGroup.module.css'

export interface ChoiceGroupProps {
  /** The row's name, shown above it: "How long you have". */
  heading: ReactNode
  /** What the row is for, under the heading, when its name alone doesn't say. */
  description?: ReactNode
  children: ReactNode
  className?: string
}

/**
 * One labelled section of a form built from choices: a small heading, an optional line on what
 * it is for, then its control (ChoiceChips, or HintedActions). Rows read as a list of questions,
 * each answered where it is asked.
 */
export function ChoiceGroup({ heading, description, children, className }: ChoiceGroupProps) {
  return (
    <section className={cx(styles.group, className)}>
      <h4 className={styles.heading}>{heading}</h4>
      {description && <p className={styles.description}>{description}</p>}
      {children}
    </section>
  )
}

export interface HintedActionProps {
  /** The button (or link) itself. */
  children: ReactNode
  /** One line under it saying what it does: what happens, and what doesn't yet. */
  hint: ReactNode
  className?: string
}

/** An action with a line under it saying what it does, so a choice between two buttons is made knowing both. */
export function HintedAction({ children, hint, className }: HintedActionProps) {
  return (
    <div className={cx(styles.action, className)}>
      {children}
      <p className={styles.description}>{hint}</p>
    </div>
  )
}
