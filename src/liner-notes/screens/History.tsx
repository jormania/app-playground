import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useNotes } from '../app/state'
import type { PastReading } from '../domain'
import { dayOf } from '../lib/merge'
import { dayWords, gb, plural } from '../lib/words'
import styles from '../styles/ui.module.css'

/** What each reading found different: what came, what went, what got better. */
export function History({ back }: { back: () => void }) {
  const { lib, today } = useNotes()
  const past = lib.past ?? []
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>History</h1>
      <p className={styles.lead}>Every reading that found something different, the latest first. It is kept on this device and in its backup.</p>
      {!past.length && <p className={styles.empty}>Nothing yet. The next reading that finds a change starts it.</p>}
      {past.map((r) => <One key={r.at} r={r} today={today} />)}
    </>
  )
}
const SOME = 12
function One({ r, today }: { r: PastReading; today: string }) {
  const [all, setAll] = useState(false)
  const groups: [string, string[]][] = [['Done', r.done], ['New', r.added], ['Changed', r.changed.map((c) => `${c.name}: ${c.what}`)], ['Gone', r.gone]]
  const long = groups.some(([, xs]) => xs.length > SOME)
  return (
    <section className={styles.past}>
      <h2>{dayWords(dayOf(new Date(r.at)), today).replace(/^./, (c) => c.toUpperCase())}</h2>
      <p className={styles.quiet}>{plural(r.albums, 'album')}, {gb(r.bytes)}{r.first && '. The first reading'}</p>
      <dl>{groups.filter(([, xs]) => xs.length).map(([name, xs]) => <div key={name}><dt>{name}{xs.length > 1 && ` (${xs.length})`}</dt><dd><ul>{(all ? xs : xs.slice(0, SOME)).map((x, i) => <li key={i}>{x}</li>)}</ul></dd></div>)}</dl>
      {long && <button type="button" className={styles.link} onClick={() => setAll((x) => !x)}>{all ? 'Show fewer' : 'Show all'}</button>}
    </section>
  )
}
