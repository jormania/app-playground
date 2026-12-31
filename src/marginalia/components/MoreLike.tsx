import { useMemo, useState } from 'react'
import { Heart, Search, Telescope } from 'lucide-react'
import { dayWords } from '../../shared/words'
import { useLibrary } from '../app/state'
import { DEMO_ALIKE } from '../data/demo'
import type { Book } from '../domain'
import { likeHere } from '../lib/alike'
import { unrated } from '../lib/rate'
import { tickedOff } from '../lib/shelf'
import { haveIt } from '../lib/wants'
import { Section } from './bits'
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

/** On Next: pick one you loved, and see what is like it. */
export function LikeOneYouLoved({ open }: { open: (id: string) => void }) {
  const { lib } = useLibrary()
  const [picked, setPicked] = useState('')
  const off = useMemo(() => tickedOff(lib.books), [lib.books])
  const all = useMemo(() => {
    const when = (b: Book) => (off.has(b.id) ? '' : b.finished ?? '')
    const by = (v: string) => lib.books.filter((b) => b.mine.verdict === v).sort((x, y) => when(y).localeCompare(when(x)) || x.title.localeCompare(y.title))
    const loved = by('loved')
    return { of: loved.length ? loved : by('liked'), word: loved.length ? 'loved' : 'liked' }
  }, [lib.books, off])
  const waiting = unrated(lib).length
  if (!all.of.length && !waiting) return null
  const book = all.of.find((b) => b.id === picked)
  if (!all.of.length) return (
    <Section title="More like the ones you loved" icon={Telescope}>
      <p className={styles.quiet}>Say what you thought of the books you’ve finished, and you can find more like the best of them here.</p>
      <p className={styles.actions}><a className={styles.plain} href="#/rate"><Heart size={18} aria-hidden /> Rate them, one tap each</a></p>
    </Section>
  )
  return (
    <Section title={`More like one you ${all.word}`} icon={Telescope}>
      <p className={styles.quiet}>Press a book, and see what’s close to it.</p>
      <ul className={`${styles.row} ${styles.choose}`}>
        {all.of.map((b) => <li key={b.id}><button type="button" aria-pressed={b.id === picked} aria-label={b.title} title={b.title} onClick={() => setPicked(b.id === picked ? '' : b.id)}><Cover book={b} /></button></li>)}
      </ul>
      {book && <div className={styles.chosen} aria-live="polite"><p className={styles.lead}>Like <cite>{book.title}</cite></p><MoreLike key={book.id} book={book} open={open} /></div>}
    </Section>
  )
}
