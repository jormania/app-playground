import { useId, type ReactNode } from 'react'
import { BookOpen } from 'lucide-react'
import { ConfirmModal } from '../../ds'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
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

export function Ask() {
  const { question: q } = useLibrary()
  return <ConfirmModal isOpen={!!q} title={q?.title ?? ''} message={q?.message ?? ''} confirmText={q?.yes} cancelText={q?.no ?? 'Cancel'} variant={q?.danger ? 'danger' : 'primary'} onConfirm={() => q?.answer(true)} onCancel={() => q?.answer(false)} />
}

/** The button that reads the Kobo, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readIt, showing } = useLibrary()
  if (reading) {
    const part = reading.total ? reading.done / reading.total : 0
    return (
      <div className={styles.progress} role="status">
        <span><i style={{ width: `${(part * 100).toFixed(1)}%` }} /></span>
        <p>{reading.what === 'books' ? <>Opening each book once: {reading.done} of {reading.total}. <em>{reading.name}</em></> : 'Reading what the Kobo remembers'} <button type="button" className={styles.link} onClick={stopReading}>Stop</button></p>
      </div>
    )
  }
  const plain = showing === 'mine' && !canRemember()
  return <FolderButton className={main ? styles.main : styles.plain} onFiles={(f) => void readIt(f)} onPick={plain ? undefined : () => void readIt()}><BookOpen size={18} aria-hidden /> Read the Kobo</FolderButton>
}
/** In the top bar: is the Kobo connected? Only where the browser can know. */
export function Connected() {
  const { there, askThere } = useLibrary()
  if (!there) return null
  if (there === 'unsure') return <button type="button" className={styles.there} data-there="unsure" title="Let the browser look whether the Kobo is connected" onClick={() => void askThere()}>Kobo?</button>
  const says = there === 'here' ? 'The Kobo is connected' : 'The Kobo isn’t connected'
  return <span className={styles.there} data-there={there} role="status" title={says}><span aria-hidden="true">{there === 'here' ? 'Kobo' : 'No Kobo'}</span><span className={styles.unseen}>{says}</span></span>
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
export function NewsList({ news, books, open }: { news: News[]; books: Book[]; open: (id: string) => void }) {
  const by = new Map(books.map((b) => [b.id, b]))
  const groups = [...new Set(news.map((n) => n.what))].map((what) => ({ what, of: news.filter((n) => n.what === what) }))
  const title = (n: News) => (by.has(n.book) ? <button type="button" className={styles.bookLink} onClick={() => open(n.book)}>{n.title}</button> : <b>{n.title}</b>)
  return (
    <ul className={styles.news}>
      {groups.flatMap(({ what, of }) => (of.length > 4 && ['added', 'removed', 'back'].includes(what)
        ? [<li key={what} data-what={what}><span>{VERB[what]} {plural(of.length, 'book')}<small>{list([...of.slice(0, 6).map((n) => n.title), ...(of.length > 6 ? [`${of.length - 6} more`] : [])])}</small></span></li>]
        : of.map((n, i) => (
          <li key={`${what}${i}`} data-what={what}>
            {by.has(n.book) ? <button type="button" className={styles.newsCover} tabIndex={-1} aria-hidden="true" onClick={() => open(n.book)}><Cover book={by.get(n.book)!} /></button> : <span className={styles.newsCover} />}
            <span>{what === 'noted' && /^\d/.test(n.said) && parseInt(n.said, 10) > 1 ? `You marked ${parseInt(n.said, 10)} places in` : VERB[what]} {title(n)}{what !== 'noted' && (n.said || n.secs) ? <small>{[n.said, n.secs && hours(n.secs)].filter(Boolean).join('. ')}</small> : null}</span>
          </li>
        ))))}
    </ul>
  )
}
