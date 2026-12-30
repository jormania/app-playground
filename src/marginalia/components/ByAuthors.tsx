import { useMemo, useState } from 'react'
import { Check, Feather, Plus, Search } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import type { AskedOf } from '../app/openLibrary'
import { useLibrary } from '../app/state'
import { DEMO_IDEAS } from '../data/demo'
import type { Book } from '../domain'
import { enjoyed, type Enjoyed } from '../lib/authors'
import { yearWords } from '../lib/kinds'
import { ideaCover, type Idea } from '../lib/openLibrary'
import { everRead, statusOf } from '../lib/shelf'
import { haveIt, wantIt } from '../lib/wants'
import { FirstFew, Section } from './bits'
import { Jacket } from './Cover'
import { Twisty } from './Twisty'
import objects from '../styles/objects.module.css'
import styles from '../styles'

/** How many authors at a time. */
const SOME = 5

/** Beyond the Kobo: what else the authors you enjoyed wrote, to look for. Open Library is asked only when you press for it. */
export function ByAuthors({ open }: { open: (id: string) => void }) {
  const { lib, today, showing, online, ideas: kept, author, lookAuthors, stopAuthors } = useLibrary()
  const demo = showing === 'demo'
  const [most, setMost] = useState(SOME)
  const ideas = demo ? DEMO_IDEAS : kept
  const all = useMemo(() => enjoyed(lib).filter((a) => !demo || DEMO_IDEAS[a.name]), [lib, demo])
  if (!all.length) return null
  const shown = all.slice(0, most)
  const todo = shown.filter((a) => !ideas[a.name])
  const oldest = shown.map((a) => ideas[a.name]?.on).filter(Boolean).sort()[0]
  // Asked again, those that were answered today can wait for the others.
  const old = shown.filter((a) => ideas[a.name]?.on !== today)
  return (
    <Section title="More by authors you enjoyed" icon={Feather}>
      <p className={styles.quiet}>Open an author to see what else of theirs you have, and what there is to look for.</p>
      {author ? <p className={styles.notice} role="status">{author.busy ? 'Open Library is slow just now. Asking again about' : `${author.done} of ${plural(author.total, 'author')} looked up. Now`} {author.name}. <button type="button" className={styles.link} onClick={stopAuthors}>Stop</button></p> : !demo && todo.length > 0 && (
        <p className={styles.actions}><button type="button" className={styles.plain} disabled={!online} onClick={() => void lookAuthors(todo)}><Search size={18} aria-hidden /> {todo.length === shown.length ? 'Look them up on Open Library' : `Look up ${todo.length === 1 ? todo[0].name : `the other ${plural(todo.length, 'author')}`}`}</button></p>
      )}
      <ul className={`${styles.twisties} ${styles.authors}`}>
        {shown.map((a) => <Author key={a.name} a={a} asked={ideas[a.name]} open={open} />)}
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

function Author({ a, asked, open }: { a: Enjoyed; asked?: AskedOf; open: (id: string) => void }) {
  const { lib, onlyThere } = useLibrary()
  // Neither what you have by now, nor what stands in Calibre and was never meant for the Kobo.
  const ideas = asked?.of.filter((i) => !haveIt(lib, i) && !onlyThere(i))
  const read = a.books.filter((b) => everRead(b) && statusOf(b) !== 'dropped')
  const there = [a.waiting.length > 0 && `${a.waiting.length} on your Kobo`, !!ideas?.length && `${ideas.length} to look for`].filter(Boolean).join(', ')
  return (
    <Twisty head={<><span><strong>{a.name}</strong> <small>{a.why}</small></span>{there && <b>{there}</b>}</>}>
      {a.waiting.length > 0 && <Books title="On your Kobo, not started" of={a.waiting} open={open} />}
      {ideas && (ideas.length ? <><h4>To look for</h4><FirstFew of={ideas} first={6}>{(some) => <ul className={styles.ideas}>{some.map((i) => <OneIdea key={i.key || i.title} i={i} />)}</ul>}</FirstFew></> : <p>Open Library knows nothing else by them that you don’t have.</p>)}
      {read.length > 0 && <Books title="You’ve read" of={read} open={open} />}
    </Twisty>
  )
}
const Books = ({ title, of, open }: { title: string; of: Book[]; open: (id: string) => void }) => (
  <><h4>{title}</h4><ul className={styles.bookLines}>{of.map((b) => <li key={b.id}><button type="button" className={styles.bookLink} data-book={b.id} onClick={() => open(b.id)}>{b.title}</button></li>)}</ul></>
)
function OneIdea({ i }: { i: Idea }) {
  const { lib, want, toast } = useLibrary()
  const [bare, setBare] = useState(false)
  const [picture, on] = [ideaCover(i), !!wantIt(lib, i)]
  const link = i.key ? `https://openlibrary.org${i.key}` : undefined
  const face = (
    <>
      <span className={objects.cover}>{picture && !bare ? <img src={picture} alt="" loading="lazy" draggable={false} referrerPolicy="no-referrer" onError={() => setBare(true)} /> : <Jacket author={i.author} title={i.title} />}</span>
      <b>{i.title}</b>
    </>
  )
  const about = [i.year !== undefined && yearWords(i.year), i.rating && `${i.rating} out of 5`].filter(Boolean).join(' · ')
  return (
    <li>
      {link ? <a href={link} target="_blank" rel="noopener noreferrer" title="See it on Open Library">{face}</a> : <div>{face}</div>}
      {about && <small>{about}</small>}
      <button type="button" className={styles.link} disabled={on} aria-label={on ? `${i.title} is on your list` : `Add ${i.title} to your list`} onClick={() => { want({ title: i.title, author: i.author, year: i.year, link }); toast(`${i.title} is on your list of books to find`) }}>{on ? <><Check size={15} aria-hidden /> On your list</> : <><Plus size={15} aria-hidden /> Add</>}</button>
    </li>
  )
}
