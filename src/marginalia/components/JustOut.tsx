import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookPlus, Trophy } from 'lucide-react'
import { readJson, writeJson } from '../../shared/storage'
import { keepFor, lead } from '../app/nav'
import { useLibrary } from '../app/state'
import { DEMO_FRESH } from '../data/demo'
import { enjoyed } from '../lib/authors'
import { crowned, ideaKey, newBooks, type Known } from '../lib/justOut'
import { haveIt } from '../lib/wants'
import { seeList } from './AddWant'
import { Section } from './bits'
import { Cover } from './Cover'
import { Ideas, whyRecent } from './Ideas'
import { useFresh } from './TheirBooks'
import styles from '../styles'

const [KNOWN, AWAY] = ['marginalia:winners-known', 'marginalia:news-away']
const FIRST = 3
const asKnown = (x: unknown): Known | null => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter((e): e is [string, string] => typeof e[1] === 'string')) : null)

/** What came out in the world since you last looked, for the front page. */
export function useJustOut() {
  const { lib, today, showing, fresh, onlyThere } = useLibrary()
  const demo = showing === 'demo'
  const [away, setAway] = useState<ReadonlySet<string>>(() => { const x = readJson<unknown>(AWAY, []); return new Set(Array.isArray(x) ? x.filter((k): k is string => typeof k === 'string') : []) })
  const authors = useMemo(() => enjoyed(lib), [lib])
  const books = useMemo(() => newBooks(lib, authors, demo ? Object.fromEntries(Object.entries(DEMO_FRESH).map(([k, v]) => [k, { ...v, on: today }])) : fresh, today, away).filter((i) => !onlyThere(i)), [lib, authors, demo, fresh, today, away, onlyThere])
  const { known, news } = useMemo(() => crowned(asKnown(readJson<unknown>(KNOWN, null)), today), [today])
  useEffect(() => { writeJson(KNOWN, known) }, [known])
  const won = demo ? [] : news.filter((w) => !away.has(w.key))
  // Only what is still news needs remembering: the rest has run out by itself.
  const putAway = (keys: string[]) => { const next = new Set([...keys, ...[...away].slice(-200)]); setAway(next); writeJson(AWAY, [...next]) }
  return { books, won, hideBooks: () => putAway(books.map(ideaKey)), hideWon: () => putAway(won.map((w) => w.key)) }
}
export type Out = ReturnType<typeof useJustOut>
const toFind = <button type="button" className={styles.link} onClick={seeList}>books to find</button>
/** All of them stand under their authors in Next, which opens there with every one in sight (ByAuthors.tsx). */
const EVERY = 'every-recent'
const seeRecent = () => { keepFor(EVERY, true); lead('#/next/find', 'authors') }
const hide = (n: number, go: () => void) => <button type="button" className={styles.link} onClick={go}>Hide {n === 1 ? 'this' : 'these'}</button>

/** Recent books by the authors you enjoyed. It says first that you don't have them: "new from" was taken for books already on the Kobo (the owner, 2026-12-31). */
export function JustPublished({ of: { books, hideBooks } }: { of: Out }) {
  const { lib, apart } = useLibrary()
  const lately = useFresh()
  useEffect(() => keepFor(EVERY, false), [])
  if (!books.length) return null
  // What the link leads to, so its number is the number you find there: with those you hid or added before.
  const there = new Set(enjoyed(lib).flatMap((a) => (lately(a.name) ?? []).map(ideaKey))).size
  const one = books.length === 1
  return (
    <Section title="Recently published" icon={BookPlus}>
      <p className={styles.quiet}>{one ? 'By an author you enjoyed. You don’t have it' : 'By authors you enjoyed. You don’t have them'} {apart ? 'on your Kobo or in Calibre' : 'on your Kobo'}. <b>Add</b> puts a book on your {toFind}.</p>
      <div className={styles.three}><Ideas by of={books.slice(0, FIRST)} why={whyRecent} /></div>
      <p className={styles.outEnd}>
        {there > Math.min(books.length, FIRST) && <button type="button" className={styles.go} onClick={seeRecent}>See all {there} <ArrowRight size={16} aria-hidden /></button>}
        {hide(books.length, hideBooks)}
      </p>
    </Section>
  )
}
/** Prizes given since this device last knew: those you have, to open, and those you don't, to add. */
export function JustWon({ of: { won, hideWon }, open }: { of: Out; open: (id: string) => void }) {
  const { lib } = useLibrary()
  if (!won.length) return null
  const all = won.map((w) => ({ ...w, book: haveIt(lib, w) }))
  const [here, lacking] = [all.filter((w) => w.book), all.filter((w) => !w.book)]
  return (
    <Section title="New prize winners" icon={Trophy}>
      {here.length > 0 && <>
        <p className={styles.quiet}>{here.length === 1 ? 'You have this one.' : 'You have these.'}</p>
        <ul className={styles.came} data-center="">{here.map((w) => <li key={w.key}><button type="button" data-book={w.book!.id} onClick={() => open(w.book!.id)}><Cover book={w.book!} /><span>{w.book!.title}</span></button><small>{w.prize}, {w.year}</small></li>)}</ul>
      </>}
      {lacking.length > 0 && <>
        <p className={styles.quiet}>{lacking.length === 1 ? 'You don’t have this one.' : 'You don’t have these.'} <b>Add</b> puts a book on your {toFind}.</p>
        <Ideas by of={lacking.map((w) => ({ key: '', title: w.title, author: w.author, why: `${w.prize}, ${w.year}` }))} why={(i) => `Won the ${i.why}`} />
      </>}
      <p className={styles.outEnd}>{hide(won.length, hideWon)}</p>
    </Section>
  )
}
