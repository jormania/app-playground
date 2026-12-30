import { Found } from '../../shared/Found'
import type { Book } from '../domain'
import { statusOf, STATUS_NAME } from '../lib/shelf'
import { VERDICT_NAME } from '../store/schema'
import { Cover } from './Cover'
import styles from '../styles/ui.module.css'

/** What a book is to you just now, in a few words. */
export const standing = (b: Book) => { const s = statusOf(b); return s === 'reading' ? `${b.percent}% read` : s === 'finished' ? (b.mine.verdict ? VERDICT_NAME[b.mine.verdict] : 'Finished') : STATUS_NAME[s] }
export function BookCard({ book: b, open, extra }: { book: Book; open: (id: string) => void; extra?: string }) {
  const s = statusOf(b)
  return (
    <button type="button" className={styles.card} data-book={b.id} data-status={s} onClick={() => open(b.id)}>
      <span className={styles.cardCover}><Cover book={b} />{s === 'reading' && <span className={styles.sofar} aria-hidden="true"><i style={{ width: `${b.percent}%` }} /></span>}</span>
      <span className={styles.cardText}><b><Found>{b.title}</Found></b>{b.author && <span><Found>{b.author.split(', ')[0]}</Found></span>}<small data-mine={b.mine.verdict ? '' : undefined}>{extra ? <Found>{extra}</Found> : standing(b)}</small></span>
    </button>
  )
}
