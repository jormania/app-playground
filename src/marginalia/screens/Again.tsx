import { useMemo, useState } from 'react'
import { Shuffle } from 'lucide-react'
import { Back } from '../../collection/bits'
import { useLibrary } from '../app/state'
import { Passage } from '../components/Passage'
import { another } from '../lib/again'
import styles from '../styles'

/**
 * One old passage to read again, and nothing else (the owner, 2026-12-30: it had become "a disjointed set of information
 * bits"). By date is a filter in Notes; pairs of books that share a few words were mostly chance.
 */
export function Again({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  const [turn, setTurn] = useState(0)
  const [now, next] = useMemo(() => [another(lib.notes, today, turn), another(lib.notes, today, turn + 1)], [lib.notes, today, turn])
  if (!now) return <><Back onClick={back} /><h1 className={styles.title}>Reread a passage</h1><p className={styles.empty}>Once you’ve marked a few passages on the Kobo, you can read them again here, one at a time.</p></>
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>Reread a passage</h1>
      <p className={styles.quiet}>Something you marked before. If you see it differently now, add a thought with the pen.</p>
      {next && next.id !== now.id && <p className={styles.actions}><button type="button" className={styles.plain} onClick={() => setTurn(turn + 1)}><Shuffle size={18} aria-hidden /> Show another</button></p>}
      <div className={styles.reread} aria-live="polite"><Passage key={now.id} note={now} book={lib.books.find((b) => b.id === now.book)} open={open} /></div>
    </>
  )
}
