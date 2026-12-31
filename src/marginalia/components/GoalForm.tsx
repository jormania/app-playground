import { useState } from 'react'
import { Modal, ModalFooter, NumberStepper, SegmentedControl } from '../../ds'
import { useLibrary } from '../app/state'
import type { Goal } from '../domain'
import { goalOf, MOST, START } from '../lib/goal'
import styles from '../styles'

/** So many books a year, or hours a week. */
export function GoalForm({ close }: { close: () => void }) {
  const { lib, setGoal, toast } = useLibrary()
  const goal = goalOf(lib)
  const [of, setOf] = useState<Goal['of']>(goal?.of ?? 'books')
  const [n, setN] = useState({ ...START, ...(goal ? { [goal.of]: goal.n } : {}) })
  const back = () => { const was = goal!; setGoal({ of: was.of, n: 0 }); toast({ message: 'Your reading goal is gone', actionLabel: 'Undo', onAction: () => setGoal({ of: was.of, n: was.n }) }); close() }
  return (
    <Modal open onClose={close} title={goal ? 'Change your goal' : 'Set a reading goal'}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); setGoal({ of, n: Math.max(1, Math.round(n[of])) }); close() }}>
        <SegmentedControl label="What it counts" value={of} onChange={(v) => setOf(v as Goal['of'])} options={[{ value: 'books', label: 'Books a year' }, { value: 'hours', label: 'Hours a week' }]} />
        <NumberStepper key={of} label="How many" min={1} max={MOST[of]} value={n[of]} onChange={(v) => setN({ ...n, [of]: v })} hint={of === 'books' ? 'Counts the books you finish from January to December.' : 'Counts the reading time your Kobo recorded, as an average over about four weeks.'} />
        <ModalFooter onCancel={close} saveLabel={goal ? 'Save' : 'Set the goal'} onDelete={goal ? back : undefined} deleteLabel="Remove the goal" />
      </form>
    </Modal>
  )
}
