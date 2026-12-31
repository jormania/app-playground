import { useMemo } from 'react'
import { Search } from 'lucide-react'
import { dayWords } from '../../shared/words'
import { useLibrary } from '../app/state'
import { DEMO_ALIKE } from '../data/demo'
import type { Book } from '../domain'
import { likeHere } from '../lib/alike'
import { haveIt } from '../lib/wants'
import { Cover } from './Cover'
import { Ideas } from './Ideas'
import styles from '../styles'

/** Like one you liked: first what waits on the Kobo, then what there is to look for. Open Library is asked only when you press for it. */
export function MoreLike({ book: b, open }: { book: Book; open: (id: string) => void }) {
  const { lib, today, showing, online, alike, liking, lookAlike, stopAlike, onlyThere } = useLibrary()
  const demo = showing === 'demo'
  const here = useMemo(() => likeHere(lib, b), [lib, b])
  const asked = demo ? DEMO_ALIKE[b.title] : alike[b.id]
  const ideas = asked?.of.filter((i) => !haveIt(lib, i) && !onlyThere(i))
  const busy = liking?.id === b.id
  return (
    <div>
      {here.length > 0 && <div className={styles.part}><h3>On your Kobo, not started</h3><ul className={styles.came}>{here.map(({ book: x, why }) => <li key={x.id}><button type="button" data-book={x.id} onClick={() => open(x.id)}><Cover book={x} /><span>{x.title}</span></button><small>{why}</small></li>)}</ul></div>}
      {(!demo || asked) && (
        <div className={styles.part}>
          <h3>To look for</h3>
          {busy ? <p className={styles.quiet} role="status">{liking.busy ? 'Open Library is slow just now. Asking again.' : 'Asking Open Library…'} <button type="button" className={styles.link} onClick={stopAlike}>Stop</button></p>
            : !ideas ? <><p className={styles.quiet}>Open Library files books by what they’re about, so it can say what is close to this one.</p><p className={styles.actions}><button type="button" className={styles.plain} disabled={!online || !!liking} onClick={() => void lookAlike(b)}><Search size={18} aria-hidden /> Look on Open Library</button></p></>
              : ideas.length ? <Ideas by of={ideas} why={`It’s like ${b.title}`} /> : <p className={styles.quiet}>Open Library knows nothing close to it that you don’t have.</p>}
          {ideas && !busy && !demo && <p className={styles.authorsEnd}><span>From Open Library, {dayWords(asked!.on, today)}. <button type="button" className={styles.link} disabled={!online || !!liking} onClick={() => void lookAlike(b)}>Look again</button></span></p>}
        </div>
      )}
      {demo && !asked && !here.length && <p className={styles.quiet}>Nothing on this Kobo is close to it.</p>}
    </div>
  )
}
