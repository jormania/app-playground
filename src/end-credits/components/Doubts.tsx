import { useMemo } from 'react'
import { CircleHelp } from 'lucide-react'
import { useDiary } from '../app/state'
import { doubtsOf, type Doubt } from '../lib/doubts'
import { beganOn } from '../lib/infer'
import styles from '../styles'
import { FirstFew, Panel } from './bits'
import { Poster } from './Poster'

/** What is asked of you, in few words, and what each answer does. */
export function Doubts({ open }: { open: (id: string) => void }) {
  const { items, lib, today, say, mark, watched, toast } = useDiary()
  const of = useMemo(() => doubtsOf(items, beganOn(lib.viewings), today), [items, lib.viewings, today])
  if (!of.length) return null
  const answers = (d: Doubt): [string, () => void][] => {
    const done = (message: string, undo: () => void) => toast({ message: `${d.t.title}: ${message}`, actionLabel: 'Undo', onAction: undo })
    const marked = (m: 'seen' | 'skipped', message: string) => () => { mark(d.t.id, d.keys, m); done(message, () => mark(d.t.id, d.keys, null)) }
    const saw = () => { const undo = watched(d.t.id, d.keys, d.day); if (undo) done('added to your diary', undo) }
    const says = (s: 'watching' | 'dropped', message: string) => () => { const was = d.t.mine.says; say(d.t.id, { says: s }); done(message, () => say(d.t.id, { says: was })) }
    if (d.why === 'first') return [['Yes, just before', saw], ['Yes, long before', marked('seen', 'watched before your diary')], ['No', marked('skipped', 'skipped')]]
    if (d.why === 'jump') return [['Yes', marked('seen', 'added to your diary')], ['No', marked('skipped', 'skipped')]]
    return [['Yes', saw], ['Not yet', says('watching', 'still to be finished')], ['I’ve dropped it', says('dropped', 'dropped')]]
  }
  return (
    <Panel title="Do you remember?" icon={CircleHelp} tone="needs" count={of.length}>
      <FirstFew of={of} first={3} what="questions">{(some) => <ul className={`${styles.rows} ${styles.doubts}`}>{some.map((d) => (
        <li key={d.id} className={styles.row}>
          <button type="button" className={styles.rowMain} onClick={() => open(d.t.id)} data-title={d.t.id}><Poster title={d.t} /><span><b>{d.t.title}</b><span>{d.ask}</span></span></button>
          <div className={styles.rowActs} role="group" aria-label={`Your answer for ${d.t.title}`}>{answers(d).map(([name, act]) => <button key={name} type="button" className={styles.small} onClick={act}>{name}</button>)}</div>
        </li>
      ))}</ul>}</FirstFew>
    </Panel>
  )
}
