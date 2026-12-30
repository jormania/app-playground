import { useId, useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import { ConfirmModal } from '../../ds'
import { canRemember } from '../../shared/drive'
import { Connected as Sign, DriveButton } from '../../shared/DriveStatus'
import { useLibrary } from '../app/state'
import { VERDICTS, type Book, type News, type Verdict } from '../domain'
import { VERDICT_NAME } from '../store/schema'
import { hours, list, plural } from '../../shared/words'
import { Cover } from './Cover'
import styles from '../styles/ui.module.css'

export function Section({ title, side, id, children, className }: { title: ReactNode; side?: ReactNode; id?: string; children?: ReactNode; className?: string }) {
  const own = useId()
  return <section className={[styles.section, className].filter(Boolean).join(' ')} aria-labelledby={id ?? own}><header><h2 id={id ?? own}>{title}</h2>{side}</header>{children}</section>
}

/** What most people don't need at first, one press away. It says what it holds. */
export function More({ words, less = 'Show less', children }: { words: string; less?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className={styles.more}><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><ChevronDown size={18} aria-hidden /> {open ? less : words}</button>{open && <div id={id}>{children}</div>}</div>
}
/** A list that starts with its first few. Two more than that aren't worth a press. */
export function FirstFew<T>({ of, first, children, what }: { of: readonly T[]; first: number; children: (some: readonly T[]) => ReactNode; what?: string }) {
  const [all, setAll] = useState(false)
  const long = of.length > first + 2
  return <>{children(long && !all ? of.slice(0, first) : of)}{long && <p className={styles.few}><button type="button" className={styles.link} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${of.length}${what ? ` ${what}` : ''}`}</button></p>}</>
}

export function Ask() {
  const { question: q } = useLibrary()
  return <ConfirmModal isOpen={!!q} title={q?.title ?? ''} message={q?.message ?? ''} confirmText={q?.yes} cancelText={q?.no ?? 'Cancel'} variant={q?.danger ? 'danger' : 'primary'} onConfirm={() => q?.answer(true)} onCancel={() => q?.answer(false)} />
}

/** The button that reads the Kobo, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readIt, showing } = useLibrary()
  return (
    <DriveButton part={reading && (reading.total ? reading.done / reading.total : 0)} meter={(part) => <span><i style={{ width: `${(part * 100).toFixed(1)}%` }} /></span>} stop={stopReading} styles={styles}
      says={reading?.what === 'books' ? <>Opening each book for the first time: {reading.done} of {reading.total}. <em>{reading.name}</em></> : 'Reading your Kobo…'}
      className={main ? styles.main : styles.plain} onFiles={(f) => void readIt(f)} onPick={showing === 'mine' && !canRemember() ? undefined : () => void readIt()}>
      <BookOpen size={18} aria-hidden /> Read the Kobo
    </DriveButton>
  )
}
/** In the top bar: is the Kobo connected? */
export function Connected() {
  const { there, askThere } = useLibrary()
  return <Sign there={there} ask={() => void askThere()} name="Kobo" styles={styles} />
}

/** What you thought of it: one of three words, or none. */
export function VerdictPicker({ book: b }: { book: Book }) {
  const { say } = useLibrary()
  return (
    <div className={styles.verdict} role="group" aria-label="What you thought of it">
      {VERDICTS.map((v: Verdict) => <button key={v} type="button" aria-pressed={b.mine.verdict === v} onClick={() => say(b.id, { verdict: b.mine.verdict === v ? undefined : v })}>{VERDICT_NAME[v]}</button>)}
    </div>
  )
}

const VERB: Record<News['what'], string> = { finished: 'You finished', started: 'You started', again: 'You went back to', moved: 'You read on in', noted: 'You marked something in', added: 'New on the Kobo:', back: 'Back on the Kobo:', removed: 'No longer on the Kobo:' }
/** What happened between two readings, each thing a sentence. Many of one kind are one sentence together. */
export function NewsList({ news, books, open, first = 1000 }: { news: News[]; books: Book[]; open: (id: string) => void; first?: number }) {
  const by = new Map(books.map((b) => [b.id, b]))
  const groups = [...new Set(news.map((n) => n.what))].map((what) => ({ what, of: news.filter((n) => n.what === what) }))
  const title = (n: News) => (by.has(n.book) ? <button type="button" className={styles.bookLink} onClick={() => open(n.book)}>{n.title}</button> : <b>{n.title}</b>)
  const rows = groups.flatMap(({ what, of }) => (of.length > 4 && ['added', 'removed', 'back'].includes(what)
        ? [<li key={what} data-what={what}><span>{VERB[what]} {plural(of.length, 'book')}<small>{list([...of.slice(0, 6).map((n) => n.title), ...(of.length > 6 ? [`${of.length - 6} more`] : [])])}</small></span></li>]
        : of.map((n, i) => (
          <li key={`${what}${i}`} data-what={what}>
            {by.has(n.book) ? <button type="button" className={styles.newsCover} tabIndex={-1} aria-hidden="true" onClick={() => open(n.book)}><Cover book={by.get(n.book)!} /></button> : <span className={styles.newsCover} />}
            <span>{what === 'noted' && /^\d/.test(n.said) && parseInt(n.said, 10) > 1 ? `You marked ${parseInt(n.said, 10)} passages in` : VERB[what]} {title(n)}{what !== 'noted' && (n.said || n.secs) ? <small>{[n.said, n.secs && hours(n.secs)].filter(Boolean).join('. ')}</small> : null}</span>
          </li>
        ))))
  return <FirstFew of={rows} first={first}>{(some) => <ul className={styles.news}>{some}</ul>}</FirstFew>
}
