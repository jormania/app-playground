import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import styles from '../styles/ui.module.css'

/** Books Open Library hasn't been asked about: what it would add, and what it is told. With `only`, just how far it is. */
export function LookUp({ only }: { only?: 'progress' }) {
  const { lib, lookUp, looking, stopLooking, showing } = useLibrary()
  const ask = lib.books.filter((b) => !b.gone && !b.asked && b.author)
  if (looking) return <p className={styles.notice} role="status">Looking up book {looking.done} of {looking.total} on Open Library. <em>{looking.name}</em> <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
  if (only || showing === 'demo' || !ask.length) return null
  return <div className={styles.offer}><button type="button" className={styles.small} onClick={() => void lookUp(ask)}>Look up {plural(ask.length, 'book')}</button><p>Open Library knows when most books were first published and what kind they are. The app sends it the title, author and ISBN, nothing else.</p></div>
}
