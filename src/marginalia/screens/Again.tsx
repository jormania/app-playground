import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Shuffle } from 'lucide-react'
import { list } from '../../shared/words'
import { useLibrary } from '../app/state'
import { Section } from '../components/bits'
import { Passage } from '../components/Passage'
import { another, meetings, thisMonth, type Meeting } from '../lib/again'
import styles from '../styles/ui.module.css'

/** Old passages, brought back without your having to remember what to look for. */
export function Again({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  const books = useMemo(() => new Map(lib.books.map((b) => [b.id, b])), [lib.books])
  const [turn, setTurn] = useState(0)
  const now = useMemo(() => another(lib.notes, today, turn), [lib.notes, today, turn])
  const month = useMemo(() => thisMonth(lib.notes, today), [lib.notes, today])
  const [met, setMet] = useState<Meeting[] | null>(null)
  useEffect(() => {
    const signal = { aborted: false }
    void meetings(lib, signal).then((m) => { if (m && !signal.aborted) setMet(m) })
    return () => { signal.aborted = true }
  }, [lib])
  const of = (id: string) => lib.notes.find((n) => n.id === id)
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>Revisit old passages</h1>
      {now ? (
        <Section title="For today" side={lib.notes.length > 1 && <button type="button" className={styles.small} onClick={() => setTurn(turn + 1)}><Shuffle size={15} aria-hidden /> Another</button>}>
          <div className={styles.again}><Passage key={now.id} note={now} book={books.get(now.book)} open={open} /></div>
        </Section>
      ) : <p className={styles.empty}>Once you’ve marked a few passages on the Kobo, they come back here one at a time.</p>}
      {month.length > 0 && <Section title={`${new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { month: 'long' })} in past years`}>
        {month.map((y) => <div key={y.year} className={styles.again}><h3 className={styles.yearHead}>{y.year}</h3><div className={styles.passages} data-alone>{y.notes.slice(0, 6).map((n) => <Passage key={n.id} note={n} book={books.get(n.book)} open={open} />)}</div></div>)}
      </Section>}
      {met && met.length > 0 && <Section title="Echoes between books">
        <p className={styles.quiet}>Passages from different books that share a few unusual words. The app only compares the words, so some pairs will be closer than others.</p>
        <ul className={styles.meetings}>
          {met.flatMap(({ one, other, words }) => { const [a, b] = [of(one.id), of(other.id)]; return a && b ? [
            <li key={one.id + other.id}><h3 className={styles.yearHead}>Both mention {list(words.map((w) => `“${w}”`))}</h3><div><Passage narrow note={a} book={books.get(a.book)} open={open} /><Passage narrow note={b} book={books.get(b.book)} open={open} /></div></li>,
          ] : [] })}
        </ul>
      </Section>}
    </>
  )
}
