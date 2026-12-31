import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { readJson, writeJson } from '../../shared/storage'
import { useLibrary } from '../app/state'
import { DEMO_FRESH } from '../data/demo'
import { enjoyed } from '../lib/authors'
import { crowned, ideaKey, newBooks, type Known } from '../lib/justOut'
import { haveIt } from '../lib/wants'
import { Cover } from './Cover'
import { Ideas } from './Ideas'
import styles from '../styles'

const [KNOWN, AWAY] = ['marginalia:winners-known', 'marginalia:news-away']
const FIRST = 3
const asKnown = (x: unknown): Known | null => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter((e): e is [string, string] => typeof e[1] === 'string')) : null)

/** What came out in the world since you last looked, for *What's new*. Null when nothing did. */
export function useJustOut() {
  const { lib, today, showing, fresh, onlyThere } = useLibrary()
  const demo = showing === 'demo'
  const [away, setAway] = useState<ReadonlySet<string>>(() => { const x = readJson<unknown>(AWAY, []); return new Set(Array.isArray(x) ? x.filter((k): k is string => typeof k === 'string') : []) })
  const authors = useMemo(() => enjoyed(lib), [lib])
  const books = useMemo(() => newBooks(lib, authors, demo ? Object.fromEntries(Object.entries(DEMO_FRESH).map(([k, v]) => [k, { ...v, on: today }])) : fresh, today, away).filter((i) => !onlyThere(i)), [lib, authors, demo, fresh, today, away, onlyThere])
  const { known, news } = useMemo(() => crowned(asKnown(readJson<unknown>(KNOWN, null)), today), [today])
  useEffect(() => { writeJson(KNOWN, known) }, [known])
  const won = demo ? [] : news.filter((w) => !away.has(w.key))
  if (!books.length && !won.length) return null
  // Only what is still news needs remembering: the rest has run out by itself.
  const putAway = () => { const next = new Set([...books.map(ideaKey), ...won.map((w) => w.key), ...[...away].slice(-200)]); setAway(next); writeJson(AWAY, [...next]) }
  return { books, won, putAway }
}

export function JustOut({ of: { books, won, putAway }, open }: { of: NonNullable<ReturnType<typeof useJustOut>>; open: (id: string) => void }) {
  const { lib } = useLibrary()
  const all = won.map((w) => ({ ...w, book: haveIt(lib, w) }))
  const [here, lacking] = [all.filter((w) => w.book), all.filter((w) => !w.book)]
  return (
    <div className={styles.happened}>
      {books.length > 0 && (
        <div>
          <h3>New from authors you enjoyed</h3>
          <div className={styles.three}><Ideas by of={books.slice(0, FIRST)} why={(i) => `New from ${i.author}, ${i.year}`} /></div>
        </div>
      )}
      {all.length > 0 && (
        <div>
          <h3>Just won a prize</h3>
          {here.length > 0 && <ul className={styles.came}>{here.map((w) => <li key={w.key}><button type="button" data-book={w.book!.id} onClick={() => open(w.book!.id)}><Cover book={w.book!} /><span>{w.book!.title}</span></button><small>{w.prize}, {w.year}</small></li>)}</ul>}
          {lacking.length > 0 && <Ideas by of={lacking.map((w) => ({ key: '', title: w.title, author: w.author, why: `${w.prize}, ${w.year}` }))} why={(i) => `Won the ${i.why}`} />}
        </div>
      )}
      <p className={styles.outEnd}>
        {books.length > FIRST && <a className={styles.go} href="#/next/find">See all {books.length} new books <ArrowRight size={16} aria-hidden /></a>}
        <button type="button" className={styles.link} onClick={putAway}>Hide {books.length + won.length === 1 ? 'this' : 'these'}</button>
      </p>
    </div>
  )
}
