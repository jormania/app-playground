import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { useLibrary } from '../app/state'
import { DEMO_FRESH, DEMO_IDEAS } from '../data/demo'
import type { Book } from '../domain'
import type { Theirs } from '../lib/authors'
import { isNew } from '../lib/fresh'
import type { Idea } from '../lib/openLibrary'
import { haveIt } from '../lib/wants'
import { Ideas } from './Ideas'
import styles from '../styles'

/** Neither what you have by now, nor what stands in Calibre and was never meant for the Kobo. */
export function useMissing() {
  const { lib, onlyThere } = useLibrary()
  return (i: Idea) => !haveIt(lib, i) && !onlyThere(i)
}
/** What an author brought out since the beginning of last year, as far as it was asked. */
export function useFresh() {
  const { fresh, showing, today } = useLibrary()
  const missing = useMissing()
  return (name: string) => (showing === 'demo' ? DEMO_FRESH[name]?.of : fresh[name]?.of.filter((i) => isNew(i.year, Number(today.slice(0, 4)))))?.filter(missing)
}
/** What else an author wrote that you don't have, as far as it was asked. What is new stands first. */
export function useToLookFor(name: string): Idea[] | undefined {
  const { ideas, showing } = useLibrary()
  const [missing, fresh] = [useMissing(), useFresh()]
  const all = (showing === 'demo' ? DEMO_IDEAS : ideas)[name]?.of.filter(missing)
  const recent = all && (fresh(name) ?? []).map((i) => ({ ...i, why: 'New' }))
  return recent && [...recent, ...all.filter((i) => !recent.some((r) => (!!r.key && r.key === i.key) || r.title === i.title))]
}
/** Asks by itself, once you've had your books looked up on Open Library: each of them once a visit, and never in the way of what you press. */
export function useQuietly(todo: Theirs[], what: 'all' | 'new') {
  const { showing, online, author, lookAuthors, settings } = useLibrary()
  const [tried, setTried] = useState<ReadonlySet<string>>(new Set())
  const next = todo.filter((a) => !tried.has(a.name))
  const go = showing === 'mine' && online && settings.askLibrary && !author && next.length > 0
  useEffect(() => {
    if (go) void lookAuthors(next, true, what).then((done) => { if (done) setTried((t) => new Set([...t, ...next.map((a) => a.name)])) })
  }, [go]) // eslint-disable-line react-hooks/exhaustive-deps
}
/** The books of theirs there are to look for, each with a button to add it. `now`: it was opened to be told, so it is asked at once. */
export function ToLookFor({ of: a, now }: { of: Theirs; now?: boolean }) {
  const { showing, online, author, lookAuthors, stopAuthors } = useLibrary()
  const found = useToLookFor(a.name)
  const demo = showing === 'demo'
  const asked = useRef(false)
  const free = !author || !!author.quiet
  useEffect(() => {
    if (!now || demo || found || !online || !free || asked.current) return
    asked.current = true
    void lookAuthors([a]).then((done) => { if (!done) asked.current = false })
  }, [now, demo, found, online, free, a, lookAuthors])
  if (found) return found.length ? <Ideas of={found} /> : <p className={styles.quiet}>Open Library knows nothing else by them that you don’t have.</p>
  if (demo) return <p className={styles.quiet}>With your own library, the app looks here for what else they wrote.</p>
  if (author) return <p className={styles.quiet} role="status">{author.busy ? 'Open Library is slow just now. Asking again.' : `Asking Open Library about ${author.name}…`} <button type="button" className={styles.link} onClick={stopAuthors}>Stop</button></p>
  return (
    <>
      <p className={styles.quiet}>{online ? 'Open Library can say what else they wrote.' : 'You’re offline. Once you’re back, Open Library can say what else they wrote.'}</p>
      <p className={styles.actions}><button type="button" className={styles.plain} disabled={!online} onClick={() => void lookAuthors([a])}><Search size={18} aria-hidden /> Look on Open Library</button></p>
    </>
  )
}
/** Titles one under the other, or the words for none. */
export const TheirList = ({ title, of, none, say, open }: { title: string; of: Book[]; none: string; say?: (b: Book) => string; open: (id: string) => void }) => (
  <><h4>{title}</h4>{of.length ? <ul className={styles.bookLines}>{of.map((b) => <li key={b.id}><button type="button" className={styles.bookLink} data-book={b.id} onClick={() => open(b.id)}>{b.title}</button>{say?.(b) && <small>{say(b)}</small>}</li>)}</ul> : <p className={styles.quiet}>{none}</p>}</>
)
