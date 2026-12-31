import { useEffect, useMemo, useRef, useState } from 'react'
import { Feather, Search } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { DEMO_IDEAS } from '../data/demo'
import { apart, enjoyed, type Enjoyed } from '../lib/authors'
import { statusOf } from '../lib/shelf'
import { Section } from './bits'
import { TheirList, ToLookFor, useToLookFor } from './TheirBooks'
import { Twisty } from './Twisty'
import styles from '../styles'

/** How many authors at a time. */
const SOME = 5

/** Beyond the Kobo: what else the authors you enjoyed wrote, to look for. Open Library is asked when you open one, or for all of them once you've had your books looked up there. */
export function ByAuthors({ open }: { open: (id: string) => void }) {
  const { lib, today, showing, online, ideas: kept, author, lookAuthors, stopAuthors, settings } = useLibrary()
  const demo = showing === 'demo'
  const [most, setMost] = useState(SOME)
  const ideas = demo ? DEMO_IDEAS : kept
  const all = useMemo(() => enjoyed(lib).filter((a) => !demo || DEMO_IDEAS[a.name]), [lib, demo])
  const shown = all.slice(0, most)
  const todo = shown.filter((a) => !ideas[a.name])
  // Each of them once a visit: what got no answer waits for you to press.
  const tried = useRef(new Set<string>())
  const next = todo.filter((a) => !tried.current.has(a.name))
  const go = !demo && online && settings.askLibrary && !author && next.length > 0
  useEffect(() => { if (go) { for (const a of next) tried.current.add(a.name); void lookAuthors(next, true) } }, [go]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.length) return null
  const oldest = shown.map((a) => ideas[a.name]?.on).filter(Boolean).sort()[0]
  // Asked again, those that were answered today can wait for the others.
  const old = shown.filter((a) => ideas[a.name]?.on !== today)
  return (
    <Section title="More by authors you enjoyed" icon={Feather}>
      <p className={styles.quiet}>Open an author to see what you’ve read, what’s on your Kobo, and what else they wrote. That last part comes from Open Library.</p>
      {author ? <p className={styles.notice} role="status">{author.busy ? 'Open Library is slow just now. Asking again about' : `${author.done} of ${plural(author.total, 'author')} looked up. Now`} {author.name}. <button type="button" className={styles.link} onClick={stopAuthors}>Stop</button></p> : !demo && todo.length > 0 && (
        <p className={styles.actions}><button type="button" className={styles.plain} disabled={!online} onClick={() => void lookAuthors(todo)}><Search size={18} aria-hidden /> {todo.length === shown.length ? 'Look them up on Open Library' : `Look up ${todo.length === 1 ? todo[0].name : `the other ${plural(todo.length, 'author')}`}`}</button></p>
      )}
      <ul className={`${styles.twisties} ${styles.authors}`}>
        {shown.map((a) => <Author key={a.name} a={a} open={open} />)}
      </ul>
      {(all.length > most || (oldest && !demo && !todo.length)) && (
        <p className={styles.authorsEnd}>
          {all.length > most && <button type="button" className={styles.link} onClick={() => setMost(most + SOME)}>Show {Math.min(SOME, all.length - most)} more {all.length - most === 1 ? 'author' : 'authors'}</button>}
          {oldest && !demo && !todo.length && <span>From Open Library, {dayWords(oldest, today)}. <button type="button" className={styles.link} disabled={!!author || !online} onClick={() => void lookAuthors(old.length ? old : shown)}>Look again</button></span>}
        </p>
      )}
    </Section>
  )
}

/** Always the same three: what you've read of theirs, what waits, and what you don't have. */
function Author({ a, open }: { a: Enjoyed; open: (id: string) => void }) {
  const ideas = useToLookFor(a.name)
  const { read, here } = apart(a.books)
  const there = [here.length > 0 && `${here.length} on your Kobo`, !!ideas?.length && `${ideas.length} to look for`].filter(Boolean).join(', ')
  return (
    <Twisty head={<><span><strong>{a.name}</strong> <small>{a.why}</small></span>{there && <b>{there}</b>}</>}>
      <TheirList title="You’ve read" of={read} none="Nothing yet." open={open} />
      <TheirList title="On your Kobo, not read" of={here} none="Nothing else of theirs is there." say={(b) => (statusOf(b) === 'reading' ? `${b.percent}% read` : statusOf(b) === 'dropped' ? 'You gave up on it' : '')} open={open} />
      <h4>To look for</h4>
      <ToLookFor of={a} now />
    </Twisty>
  )
}
