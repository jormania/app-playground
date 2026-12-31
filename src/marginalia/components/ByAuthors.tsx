import { useMemo, useState } from 'react'
import { Feather, Search } from 'lucide-react'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { DEMO_IDEAS } from '../data/demo'
import { apart, enjoyed, type Enjoyed } from '../lib/authors'
import type { Idea } from '../lib/openLibrary'
import { statusOf } from '../lib/shelf'
import { AddWant } from './AddWant'
import { Section } from './bits'
import { IdeaCover, ideaLink } from './Ideas'
import { TheirList, ToLookFor, useFresh, useQuietly, useToLookFor } from './TheirBooks'
import { Twisty } from './Twisty'
import styles from '../styles'

/** How many authors at a time. */
const SOME = 5
/** How many are asked what they brought out lately, how many such books stand under a name, and after how many days it is asked again. */
const [ASKED, EACH, DAYS] = [20, 2, 30]

/**
 * The authors you enjoyed, those with a new book first. Beyond the Kobo: Open Library is asked when you open one, or for all
 * of them once you've had your books looked up there. New books had a section of their own, about the same people (2026-12-31).
 */
export function ByAuthors({ open }: { open: (id: string) => void }) {
  const { lib, today, showing, online, ideas: kept, fresh, freshHad, author, lookAuthorsUp, stopAuthors } = useLibrary()
  const demo = showing === 'demo'
  const [most, setMost] = useState(SOME)
  const ideas = demo ? DEMO_IDEAS : kept
  const lately = useFresh()
  const all = useMemo(() => enjoyed(lib).filter((a) => !demo || DEMO_IDEAS[a.name]), [lib.books, lib.notes, demo]) // eslint-disable-line react-hooks/exhaustive-deps
  // Put in order again only when a whole round of asking is over: a name must not run off while you read what is under it.
  const round = !!author && author.total > 1
  const order = useMemo(() => {
    const year = new Map(all.map((a) => [a.name, Math.max(0, ...(lately(a.name) ?? []).map((i) => i.year ?? 0))]))
    return [...all].sort((a, b) => year.get(b.name)! - year.get(a.name)!)
  }, [all, round, freshHad]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = order.slice(0, most)
  const first = all.slice(0, ASKED)
  const todo = shown.filter((a) => !ideas[a.name])
  const never = first.filter((a) => !fresh[a.name])
  const old = (on = '') => !on || (Date.parse(today) - Date.parse(on)) / 86_400_000 > DAYS || on.slice(0, 4) !== today.slice(0, 4)
  useQuietly(todo, 'all')
  useQuietly(first.filter((a) => old(fresh[a.name]?.on)), 'new')
  if (!all.length) return null
  const since = Number(today.slice(0, 4)) - 1
  const oldest = [...shown.map((a) => ideas[a.name]?.on), ...first.map((a) => fresh[a.name]?.on)].filter(Boolean).sort()[0]
  // Asked again, those that were answered today can wait for the others.
  const again = <T extends { name: string }>(of: T[], had: Record<string, { on: string }>) => { const xs = of.filter((a) => had[a.name]?.on !== today); return xs.length ? xs : of }
  const missing = todo.length > 0 || never.length > 0
  const none = !demo && !missing && !author && !first.some((a) => lately(a.name)?.length)
  return (
    <Section title="Authors you enjoyed" icon={Feather}>
      <p className={styles.quiet}>Open one to see what you’ve read, what’s on your Kobo, and what else they wrote. That last part comes from Open Library, which doesn’t know every book.{none && ` It knows of nothing new by them since the start of ${since} that you don’t have.`}</p>
      {author ? <p className={styles.notice} role="status">{author.busy ? 'Open Library is slow just now. Asking again about' : `${author.fresh ? 'Looking for new books: ' : ''}${author.done} of ${plural(author.total, 'author')}${author.fresh ? '' : ' looked up'}. Now`} {author.name}. <button type="button" className={styles.link} onClick={stopAuthors}>Stop</button></p> : !demo && missing && (
        <p className={styles.actions}><button type="button" className={styles.plain} disabled={!online} onClick={() => void lookAuthorsUp(todo, never)}><Search size={18} aria-hidden /> {!todo.length ? 'Look for new books by them' : todo.length === shown.length ? 'Look them up on Open Library' : `Look up ${todo.length === 1 ? todo[0].name : `the other ${plural(todo.length, 'author')}`}`}</button></p>
      )}
      <ul className={`${styles.twisties} ${styles.authors}`}>
        {shown.map((a) => <Author key={a.name} a={a} open={open} />)}
      </ul>
      {(all.length > most || (oldest && !demo && !missing)) && (
        <p className={styles.authorsEnd}>
          {all.length > most && <button type="button" className={styles.link} onClick={() => setMost(most + SOME)}>Show {Math.min(SOME, all.length - most)} more {all.length - most === 1 ? 'author' : 'authors'}</button>}
          {oldest && !demo && !missing && <span>From Open Library, {dayWords(oldest, today)}. <button type="button" className={styles.link} disabled={!!author || !online} onClick={() => void lookAuthorsUp(again(shown, ideas), again(first, fresh))}>Look again</button></span>}
        </p>
      )}
    </Section>
  )
}

/** Always the same three: what you've read of theirs, what waits, and what you don't have. A new book stands under the name, with its Add. */
function Author({ a, open }: { a: Enjoyed; open: (id: string) => void }) {
  const ideas = useToLookFor(a.name)
  const recent = useFresh()(a.name)?.slice(0, EACH) ?? []
  const { read, here } = apart(a.books)
  const there = [here.length > 0 && `${here.length} on your Kobo`, !!ideas?.length && `${ideas.length} to look for`].filter(Boolean).join(', ')
  return (
    <Twisty
      head={<><span><strong>{a.name}</strong> <small>{a.why}</small></span>{there && <b>{there}</b>}</>}
      under={recent.length > 0 && <ul className={styles.recent}>{recent.map((i) => <Recent key={i.key || i.title} i={i} />)}</ul>}
    >
      <TheirList title="You’ve read" of={read} none="Nothing yet." open={open} />
      <TheirList title="On your Kobo, not read" of={here} none="Nothing else of theirs is there." say={(b) => (statusOf(b) === 'reading' ? `${b.percent}% read` : statusOf(b) === 'dropped' ? 'You gave up on it' : '')} open={open} />
      <h4>To look for</h4>
      <ToLookFor of={a} now />
    </Twisty>
  )
}
function Recent({ i }: { i: Idea }) {
  const link = ideaLink(i)
  const words = <><IdeaCover i={i} /><span><b>{i.title}</b><small>New, {i.year}</small></span></>
  return <li>{link ? <a href={link} target="_blank" rel="noopener noreferrer" title="See it on Open Library">{words}</a> : <div>{words}</div>}<AddWant w={{ title: i.title, author: i.author, year: i.year, link, why: `New from ${i.author}, ${i.year}` }} /></li>
}
