import { useMemo, useState } from 'react'
import { Copy, Download, Search } from 'lucide-react'
import { dayStamp, downloadFile } from '../../shared/backup'
import { copyRich } from '../../shared/share'
import { plural } from '../../shared/words'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { Cover } from '../components/Cover'
import { Passage } from '../components/Passage'
import type { Note } from '../domain'
import { manyNotes } from '../lib/copy'
import { asMarkdown, findNotes, inBookOrder } from '../lib/shelf'
import styles from '../styles/ui.module.css'

type Only = '' | 'said' | 'star' | 'gone'
interface Look { query: string; book: string; only: Only; by: 'book' | 'day' }
const START: Look = { query: '', book: '', only: '', by: 'book' }
const ONLY: [Only, string][] = [['', 'All'], ['said', 'With your words'], ['star', 'Starred'], ['gone', 'Gone from the Kobo']]
/** How many are drawn before you ask for more. */
const SOME = 60

export function Notes({ open }: { open: (id: string) => void }) {
  const { lib, toast } = useLibrary()
  const [look, setLook_] = useState<Look>(() => ({ ...START, ...(recall('notes') as Partial<Look> | undefined) }))
  const [most, setMost] = useState(SOME)
  const setLook = (p: Partial<Look>) => { const next = { ...look, ...p }; setLook_(next); setMost(SOME); keepFor('notes', next) }
  const found = useMemo(() => findNotes(lib, look), [lib, look])
  const books = useMemo(() => new Map(lib.books.map((b) => [b.id, b])), [lib.books])
  const withNotes = lib.books.filter((b) => lib.notes.some((n) => n.book === b.id)).sort((a, b) => a.title.localeCompare(b.title))
  if (!lib.notes.length) return <><h1 className={styles.title}>Notes</h1><p className={styles.empty}>Nothing marked yet. Hold a finger on a word on the Kobo, drag to the end of the passage, and lift: it’s highlighted. Tap <b>Add note</b> to write beside it. Next time the Kobo is read, it’s here.</p></>
  // By book, the book you marked last first; found is newest first already.
  const groups: [string, Note[]][] = []
  if (look.by === 'book') { const by = new Map<string, Note[]>(); for (const n of found) by.set(n.book, [...(by.get(n.book) ?? []), n]); let n = 0; for (const [id, ns] of by) { if (n >= most) break; groups.push([id, inBookOrder(ns)]); n += ns.length } }
  const copy = async (ns: Note[]) => { const { plain, html } = manyNotes(lib, ns); toast((await copyRich(plain, html)) ? `${plural(ns.length, 'note')} copied` : { message: 'This browser wouldn’t copy them. Save them as a file instead.', tone: 'danger' }) }
  const drawn = look.by === 'book' ? groups.reduce((n, [, ns]) => n + ns.length, 0) : Math.min(most, found.length)
  return (
    <>
      <h1 className={styles.title}>Notes</h1>
      <p className={styles.quiet} data-under=""><a href="#/again">Come across some again</a>: one for today, this month in other years, and books that say the same words.</p>
      <div className={styles.finder}><label className={styles.search}><Search size={18} aria-hidden /><input type="search" value={look.query} onChange={(e) => setLook({ query: e.target.value })} placeholder="A word, a book, an author" aria-label="Find a note" /></label></div>
      <div className={styles.states} role="group" aria-label="Which notes">{ONLY.filter(([o]) => !o || look.only === o || findNotes(lib, { query: '', book: '', only: o }).length).map(([o, name]) => <button key={o} type="button" aria-pressed={look.only === o} onClick={() => setLook({ only: o })}>{name}</button>)}</div>
      <div className={styles.selects}>
        <label className={styles.pick} data-on={look.book ? '' : undefined}><span>Book</span><select value={look.book} onChange={(e) => setLook({ book: e.target.value })}><option value="">Any</option>{withNotes.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></label>
        <label className={styles.pick}><span>In order of</span><select value={look.by} onChange={(e) => setLook({ by: e.target.value as Look['by'] })}><option value="book">Book</option><option value="day">Day, newest first</option></select></label>
      </div>
      <p className={styles.found} role="status">{plural(found.length, 'note')} {found.length > 0 && <span className={styles.foundTools}>
        <button type="button" className={styles.small} onClick={() => void copy(found)}><Copy size={15} aria-hidden /> {found.length === 1 ? 'Copy it' : 'Copy all'}</button>
        <button type="button" className={styles.small} onClick={() => downloadFile(`marginalia-notes-${dayStamp()}.md`, asMarkdown(lib, found))}><Download size={15} aria-hidden /> Save as a file</button>
      </span>}</p>
      {!found.length && <p className={styles.empty}>No note has that in it.</p>}
      {look.by === 'book' ? groups.map(([id, ns]) => {
        const b = books.get(id)
        return (
          <section key={id} className={styles.notebook} aria-label={b?.title ?? 'A book no longer here'}>
            {b && <button type="button" className={styles.notebookHead} onClick={() => open(b.id)} data-book={b.id}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}</span></button>}
            <div className={styles.passages}>{ns.map((n) => <Passage key={n.id} note={n} />)}</div>
            {ns.length > 1 && groups.length > 1 && <button type="button" className={styles.small} data-under="" onClick={() => void copy(ns)} aria-label={`Copy the ${ns.length} notes in ${b?.title ?? 'this book'}`}><Copy size={15} aria-hidden /> Copy these {ns.length}</button>}
          </section>
        )
      }) : <div className={styles.passages} data-alone>{found.slice(0, most).map((n) => <Passage key={n.id} note={n} book={books.get(n.book)} open={open} />)}</div>}
      {drawn < found.length && <button type="button" className={styles.plain} onClick={() => setMost(most + SOME)}>Show more ({found.length - drawn} left)</button>}
    </>
  )
}
