import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { DEMO_IDEAS } from '../data/demo'
import { enjoyed, type Enjoyed } from '../lib/authors'
import { knowingOf } from '../lib/choose'
import { yearWords } from '../lib/kinds'
import { BETWEEN, ideaCover, moreBy, type Idea } from '../lib/openLibrary'
import { haveIt, wantIt } from '../lib/wants'
import { FirstFew, Section } from './bits'
import { Jacket } from './Cover'
import objects from '../styles/objects.module.css'
import styles from '../styles/ui.module.css'

/** What Open Library said of an author, and when. */
export interface Asked { on: string; of: Idea[] }
/** How many authors at a time. */
const SOME = 5
const HAD = 'ideas'
/** What was kept, whatever an older version of the app kept there. */
const asKept = (x: unknown): Record<string, Asked> => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([, v]) => v && typeof v === 'object' && Array.isArray((v as Asked).of)))

/** Beyond the Kobo: what else the authors you enjoyed wrote, to look for. Open Library is asked only when you press for it. */
export function ByAuthors({ open }: { open: (id: string) => void }) {
  const { lib, today, showing, store, asking, toast, online } = useLibrary()
  const demo = showing === 'demo'
  const [kept, setKept] = useState<Record<string, Asked>>({})
  const [most, setMost] = useState(SOME)
  const [busy, setBusy] = useState('')
  const stop = useRef<AbortController | null>(null)
  useEffect(() => () => stop.current?.abort(), [])
  useEffect(() => { if (!demo) void store.get(HAD).then((x) => setKept(asKept(x))).catch(() => {}) }, [store, demo])
  const ideas = demo ? DEMO_IDEAS : kept
  const all = useMemo(() => enjoyed(lib).filter((a) => !demo || DEMO_IDEAS[a.name]), [lib, demo])
  if (!all.length) return null
  const shown = all.slice(0, most)
  const todo = shown.filter((a) => !ideas[a.name])
  const oldest = shown.map((a) => ideas[a.name]?.on).filter(Boolean).sort()[0]
  const look = async (authors: Enjoyed[]) => {
    const s = (stop.current = new AbortController())
    let now = kept
    try {
      for (const [i, a] of authors.entries()) {
        setBusy(a.name)
        const of = await moreBy(a.name, a.books.map((b) => ({ title: b.title, key: b.asked?.key })), knowingOf(lib, today).language, { ...asking, signal: s.signal })
        s.signal.throwIfAborted()
        now = { ...now, [a.name]: { on: today, of: of.slice(0, 12) } }
        setKept(now)
        await store.set(HAD, now)
        if (i < authors.length - 1) await (asking?.wait ?? ((ms: number) => new Promise((r) => setTimeout(r, ms))))(BETWEEN)
      }
    } catch (e) { if (!s.signal.aborted) toast({ message: (e as Error).message, tone: 'danger' }) } finally { if (!s.signal.aborted) setBusy('') }
  }
  return (
    <Section title="More by authors you enjoyed">
      <p className={styles.quiet}>Books of theirs that you don’t have, best known first. Add one, and it goes to your list of books to find.</p>
      {!demo && todo.length > 0 && (
        <p className={styles.actions}><button type="button" className={styles.plain} disabled={!!busy || !online} onClick={() => void look(todo)}><Search size={18} aria-hidden /> {busy ? `Looking up ${busy}…` : todo.length === shown.length ? 'Look them up on Open Library' : `Look up ${plural(todo.length, 'more author')}`}</button></p>
      )}
      <ul className={styles.authors} aria-live="polite">
        {shown.map((a) => <Author key={a.name} a={a} asked={ideas[a.name]} open={open} />)}
      </ul>
      {(all.length > most || (oldest && !demo && !todo.length)) && (
        <p className={styles.authorsEnd}>
          {all.length > most && <button type="button" className={styles.link} onClick={() => setMost(most + SOME)}>Show {Math.min(SOME, all.length - most)} more {all.length - most === 1 ? 'author' : 'authors'}</button>}
          {oldest && !demo && !todo.length && <span>From Open Library, {dayWords(oldest, today)}. <button type="button" className={styles.link} disabled={!!busy || !online} onClick={() => void look(shown)}>{busy ? 'Looking…' : 'Look again'}</button></span>}
        </p>
      )}
    </Section>
  )
}

function Author({ a, asked, open }: { a: Enjoyed; asked?: Asked; open: (id: string) => void }) {
  const { lib, onlyThere } = useLibrary()
  // Neither what you have by now, nor what stands in Calibre and was never meant for the Kobo.
  const ideas = asked?.of.filter((i) => !haveIt(lib, i) && !onlyThere(i))
  return (
    <li>
      <div>
        <h3>{a.name}</h3>
        <p>{a.why}</p>
        {a.waiting.length > 0 && <p>Waiting on your Kobo: {a.waiting.slice(0, 3).map((b, i) => <span key={b.id}>{i > 0 && ', '}<button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button></span>)}{a.waiting.length > 3 && ` and ${a.waiting.length - 3} more`}</p>}
      </div>
      {ideas && (ideas.length ? <div><FirstFew of={ideas} first={6}>{(some) => <ul className={styles.ideas}>{some.map((i) => <OneIdea key={i.key || i.title} i={i} />)}</ul>}</FirstFew></div> : <p>Open Library knows nothing else by them that you don’t have.</p>)}
    </li>
  )
}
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
