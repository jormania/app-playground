import type { CSSProperties } from 'react'
import { BookOpen } from 'lucide-react'
import { FirstFew, Leds, More, Panel } from '../../collection/bits'
import { canRemember } from '../../shared/drive'
import { Connected as Sign, DriveButton } from '../../shared/DriveStatus'
import { useLibrary } from '../app/state'
import { VERDICTS, type Book, type Verdict } from '../domain'
import type { Figure } from '../lib/insights'
import { VERDICT_NAME } from '../store/schema'
import styles from '../styles'

export { FirstFew, More, Panel as Section }

/** The button that reads the Kobo, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readIt, showing } = useLibrary()
  return (
    <DriveButton part={reading && (reading.total ? reading.done / reading.total : 0)} meter={(part) => <Leds part={part} />} stop={stopReading} styles={styles}
      says={reading?.what === 'books' ? <>Opening each book for the first time: {reading.done} of {reading.total}. <em>{reading.name}</em></> : 'Reading your Kobo…'}
      className={main ? styles.main : styles.plain} onFiles={(f) => void readIt(f)} onPick={showing === 'mine' && !canRemember() ? undefined : () => void readIt()}>
      <BookOpen size={18} aria-hidden /> Read the Kobo
    </DriveButton>
  )
}
/** In the top bar: is the Kobo connected? */
export function Connected() {
  const { there, askThere } = useLibrary()
  return <Sign there={there} ask={() => void askThere()} name="Kobo" styles={styles} />
}

/** Three words, one press. `big`: where nothing else is asked. */
export const Verdicts = ({ value, pick, big }: { value?: Verdict; pick: (v: Verdict) => void; big?: boolean }) => (
  <div className={styles.verdict} data-big={big || undefined} role="group" aria-label="What you thought of it">
    {VERDICTS.map((v) => <button key={v} type="button" aria-pressed={value === v} onClick={() => pick(v)}>{VERDICT_NAME[v]}</button>)}
  </div>
)
/** What you thought of it: one of three words, or none. */
export function VerdictPicker({ book: b }: { book: Book }) {
  const { say } = useLibrary()
  return <Verdicts value={b.mine.verdict} pick={(v) => say(b.id, { verdict: b.mine.verdict === v ? undefined : v })} />
}

/** Numbers worth knowing, each with what it counts and what puts it in proportion. */
export const Figures = ({ of, main }: { of: Figure[]; main?: boolean }) => (of.length ? <ul className={styles.figures} data-main={main || undefined} style={{ '--n': Math.min(4, of.length) } as CSSProperties}>{of.map((f) => <li key={f.of}><b>{f.n}</b> <span>{f.of}</span>{f.more && <small>{f.more}</small>}</li>)}</ul> : null)
