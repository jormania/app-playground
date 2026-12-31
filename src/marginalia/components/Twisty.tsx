import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Book } from '../domain'
import styles from '../styles'

/** A line that opens to what it counts, and is closed until you ask. */
export function Twisty({ head, under, children }: { head: ReactNode; /** Stands there while it is closed. */ under?: ReactNode; children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <li className={styles.twisty}>
      <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setShown(!shown)}><ChevronDown size={18} aria-hidden />{head}</button>
      {shown ? <div id={id}>{children}</div> : under}
    </li>
  )
}
/** Books one under the other, each with a few words under it. */
export function BookLines({ books, say, open }: { books: Book[]; say: (b: Book) => string; open: (id: string) => void }) {
  return <ul className={styles.bookLines}>{books.map((b) => <li key={b.id}><button type="button" className={styles.bookLink} data-book={b.id} onClick={() => open(b.id)}>{b.title}</button><small>{say(b)}</small></li>)}</ul>
}
