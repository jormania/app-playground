import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Book } from '../domain'
import { Cover } from './Cover'
import styles from '../styles'

export type Fact = [icon: LucideIcon, says: ReactNode]
/** A few facts, each with its sign and room around it: never a sentence full of commas. What isn't known is left out. */
export const Facts = ({ of, down }: { of: (Fact | false | undefined)[]; /** One under the other. */ down?: boolean }) => {
  const there = of.filter((f): f is Fact => !!f)
  return there.length ? <ul className={styles.known} data-down={down || undefined}>{there.map(([Icon, says], i) => <li key={i}><Icon size={15} aria-hidden /><span>{says}</span></li>)}</ul> : null
}
/** One book in a list about what you are reading: its cover and its name, how far, and what else there is to say. */
export function BookRow({ book, title, far, facts, open, children }: { book?: Book; title: string; far?: ReactNode; facts: (Fact | false | undefined)[]; open: (id: string) => void; /** How far, drawn. */ children?: ReactNode }) {
  return (
    <li>
      {book ? <button type="button" className={styles.wayCover} tabIndex={-1} aria-hidden="true" onClick={() => open(book.id)}><Cover book={book} /></button> : <span />}
      <div>
        <p>{book ? <button type="button" className={styles.bookLink} data-book={book.id} onClick={() => open(book.id)}>{title}</button> : <b>{title}</b>}{far && <b>{far}</b>}</p>
        {children}
        <Facts of={facts} />
      </div>
    </li>
  )
}
