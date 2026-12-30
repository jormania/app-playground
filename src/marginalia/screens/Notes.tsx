import { useMemo, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { dayStamp, downloadFile } from '../../shared/backup'
import { FilterBar } from '../../shared/FilterBar'
import { Finding, Found } from '../../shared/Found'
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
const ONLY: [Only, string][] = [['', 'All'], ['said', 'With your comments'], ['star', 'Starred'], ['gone', 'No longer on the Kobo']]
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
  if (!lib.notes.length) return <><h1 className={styles.title}>Notes</h1><p className={styles.empty}>Nothing marked yet. On the Kobo, hold a finger on a word, drag to the end of the passage and let go to highlight it. Tap <b>Add note</b> to write beside it. You’ll find both here the next time you connect it.</p></>
  // By book, the book you marked last first; found is newest first already.
  const groups: [string, Note[]][] = []
  if (look.by === 'book') { const by = new Map<string, Note[]>(); for (const n of found) by.set(n.book, [...(by.get(n.book) ?? []), n]); let n = 0; for (const [id, ns] of by) { if (n >= most) break; groups.push([id, inBookOrder(ns)]); n += ns.length } }
  const copy = async (ns: Note[]) => { const { plain, html } = manyNotes(lib, ns); toast((await copyRich(plain, html)) ? `${plural(ns.length, 'note')} copied` : { message: 'Your browser didn’t allow copying. Save them as a file instead.', tone: 'danger' }) }
  const drawn = look.by === 'book' ? groups.reduce((n, [, ns]) => n + ns.length, 0) : Math.min(most, found.length)
  return (
    <>
      <h1 className={styles.title}>Notes</h1>
      <FilterBar
        className={styles.filters}
        search={{ value: look.query, set: (query) => setLook({ query }), label: 'Find a note', placeholder: 'A word, a book, an author' }}
        quick={{ label: 'Which notes', value: look.only, set: (only) => setLook({ only: only as Only }), options: ONLY.filter(([o]) => !o || look.only === o || findNotes(lib, { query: '', book: '', only: o }).length).map(([value, label]) => ({ value, label })) }}
        fields={[{ key: 'book', label: 'Book', value: look.book, set: (book) => setLook({ book }), options: withNotes.map((b) => ({ value: b.id, label: b.title })) }]}
        sort={{ value: look.by, set: (by) => setLook({ by: by as Look['by'] }), options: [{ value: 'book', label: 'Book' }, { value: 'day', label: 'Newest first' }] }}
        found={plural(found.length, 'note')}
        tools={!look.query && !look.book && !look.only && <a href="#/again">Revisit old passages</a>}
        side={found.length > 0 && <>
          <button type="button" className={styles.small} onClick={() => void copy(found)}><Copy size={15} aria-hidden /> {found.length === 1 ? 'Copy' : 'Copy all'}</button>
          <button type="button" className={styles.icon} aria-label="Save as a file" title="Save as a file" onClick={() => downloadFile(`marginalia-notes-${dayStamp()}.md`, asMarkdown(lib, found))}><Download size={18} aria-hidden /></button>
        </>}
        clear={() => setLook({ ...START, by: look.by })}
      />
      <Finding query={look.query}>
      {!found.length && <p className={styles.empty}>No notes match. Try fewer words or filters.</p>}
      {look.by === 'book' ? groups.map(([id, ns]) => {
        const b = books.get(id)
        return (
          <section key={id} className={styles.notebook} aria-label={b?.title ?? 'A book you’ve removed'}>
            {b && <button type="button" className={styles.notebookHead} onClick={() => open(b.id)} data-book={b.id}><Cover book={b} /><span><b><Found>{b.title}</Found></b>{b.author && <span><Found>{b.author}</Found></span>}</span></button>}
            <div className={styles.passages}>{ns.map((n) => <Passage key={n.id} note={n} />)}</div>
            {ns.length > 1 && groups.length > 1 && <button type="button" className={styles.small} data-under="" onClick={() => void copy(ns)} aria-label={`Copy the ${ns.length} notes in ${b?.title ?? 'this book'}`}><Copy size={15} aria-hidden /> Copy these {ns.length}</button>}
          </section>
        )
      }) : <div className={styles.passages} data-alone>{found.slice(0, most).map((n) => <Passage key={n.id} note={n} book={books.get(n.book)} open={open} />)}</div>}
      {drawn < found.length && <button type="button" className={styles.plain} onClick={() => setMost(most + SOME)}>Show more ({found.length - drawn} left)</button>}
      </Finding>
    </>
  )
}
