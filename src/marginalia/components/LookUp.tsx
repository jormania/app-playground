import { plural } from '../../shared/words'
import { askable, toAsk } from '../app/openLibrary'
import { useLibrary } from '../app/state'
import styles from '../styles'

/** Books Open Library hasn't been asked about: what it would add, and what it is told. With `only`, just how far it is. */
export function LookUp({ only }: { only?: 'progress' }) {
  const { lib, lookUpRest, looking, left, stopLooking, showing, online, settings } = useLibrary()
  const [all, todo] = [askable(lib).length, toAsk(lib).length]
  const button = (words: string) => <button type="button" className={styles.link} onClick={() => void lookUpRest()}>{words}</button>
  if (looking) return <p className={styles.notice} role="status">{looking.total === 1 ? 'Asking Open Library.' : `Open Library has been asked about ${looking.done} of ${looking.total} books.`} {looking.busy ? 'It’s slow just now. Asking again about' : 'Now'} <em>{looking.name}</em>. <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
  if (only || showing === 'demo' || !todo) return null
  const far = `${all - todo} of ${all} books are done.`
  if (left && settings.askLibrary) return <p className={styles.notice} role="status">{!online ? `You’re offline. ${far} The rest follow when you’re back online.` : left === 'down' ? <>Open Library isn’t answering just now. {far} The app tries again in a few minutes. {button('Try now')}</> : <>{far} {button('Look up the rest')}</>}</p>
  return <div className={styles.offer}><button type="button" className={styles.small} disabled={!online} onClick={() => void lookUpRest()}>{todo < all ? `Look up the other ${plural(todo, 'book')}` : `Look up ${plural(todo, 'book')}`}</button><p>{todo < all && todo > 1 ? `${far} ` : ''}Open Library knows when most books were first published and what kind they are. The app sends it the title, author and ISBN, nothing else.</p></div>
}
