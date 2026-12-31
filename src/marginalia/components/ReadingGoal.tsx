import { useState } from 'react'
import { Target } from 'lucide-react'
import { Leds } from '../../collection/bits'
import { readJson, writeJson } from '../../shared/storage'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { goalOf, goalWords, progress } from '../lib/goal'
import { Section } from './bits'
import { GoalForm } from './GoalForm'
import styles from '../styles'

const PASSED = 'marginalia:goal-passed'
/** On the front page: how far you are with your goal; or, once, the offer to set one. Settings has it too. */
export function ReadingGoal() {
  const { lib, today } = useLibrary()
  const [passed, setPassed] = useState(() => readJson<unknown>(PASSED, false) === true)
  const [open, setOpen] = useState(false)
  const goal = goalOf(lib)
  const form = open && <GoalForm close={() => setOpen(false)} />
  if (!goal) return passed ? null : (
    <Section title="A reading goal" icon={Target}>
      <p className={styles.quiet}>Pick a number of books a year or hours a week, and see here how far you are.</p>
      <div className={styles.actions}><button type="button" className={styles.plain} onClick={() => setOpen(true)}><Target size={18} aria-hidden /> Set a goal</button><button type="button" className={styles.link} onClick={() => { setPassed(true); writeJson(PASSED, true) }}>No, thanks</button></div>
      {form}
    </Section>
  )
  const p = progress(lib, goal, today)
  const { lead, more } = goalWords(goal, p, today)
  return (
    <Section title="Your reading goal" icon={Target}>
      <div className={styles.goal}>
        <p className={styles.lead}>{lead}</p>
        {p.is !== null && <Leds part={Math.min(1, p.is / p.of)} />}
        <p className={styles.quiet}>{more} <button type="button" className={styles.link} aria-label="Change your goal" onClick={() => setOpen(true)}>Change</button></p>
      </div>
      {form}
    </Section>
  )
}
/** In Settings, for a goal that isn't there yet or is to be another. */
export function GoalSetting() {
  const { lib } = useLibrary()
  const [open, setOpen] = useState(false)
  const goal = goalOf(lib)
  return (
    <section className={styles.panel}>
      <h2>Reading goal</h2>
      <p className={styles.quiet}>{goal ? `${plural(goal.n, goal.of === 'books' ? 'book' : 'hour')} a ${goal.of === 'books' ? 'year' : 'week'}.` : 'None set.'} <button type="button" className={styles.link} onClick={() => setOpen(true)}>{goal ? 'Change it' : 'Set one'}</button></p>
      {open && <GoalForm close={() => setOpen(false)} />}
    </section>
  )
}
