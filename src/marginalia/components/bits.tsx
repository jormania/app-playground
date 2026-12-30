import { BookOpen } from 'lucide-react'
import { FirstFew, Leds, More, Panel } from '../../collection/bits'
import { canRemember } from '../../shared/drive'
import { Connected as Sign, DriveButton } from '../../shared/DriveStatus'
import { useLibrary } from '../app/state'
import { VERDICTS, type Book, type News, type Verdict } from '../domain'
import { VERDICT_NAME } from '../store/schema'
import { hours, list, plural } from '../../shared/words'
import { Cover } from './Cover'
import styles from '../styles'

export { FirstFew, More, Panel as Section }

/** The button that reads the Kobo, and what it shows while it does. */
export function ReadButton({ main = true }: { main?: boolean }) {
  const { reading, stopReading, readIt, showing } = useLibrary()
  return (
    <DriveButton part={reading && (reading.total ? reading.done / reading.total : 0)} meter={(part) => <Leds part={part} />} stop={stopReading} styles={styles}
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
/** The same under a book's own cover, where its name is already said. */
const happened = (n: News) => {
  const marks = parseInt(n.said, 10)
  const more = [n.said, n.secs && hours(n.secs)].filter(Boolean).join('. ')
  if (n.what === 'noted') return marks > 1 ? `You marked ${marks} passages` : 'You marked something'
  return { finished: 'Finished', started: 'Started', again: 'You went back to it', moved: 'You read on', added: 'New on the Kobo', back: 'Back on the Kobo', removed: 'No longer on the Kobo' }[n.what] + (more ? `. ${more}` : '')
}
/** What happened between two readings, each thing a sentence. Many of one kind are one sentence together. */
export function NewsList({ news, books, open, first = 1000, covers }: { /** As pictures, on the front page. */ covers?: boolean; news: News[]; books: Book[]; open: (id: string) => void; first?: number }) {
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
  // On the front page a book stands there once, with everything that happened to it.
  if (covers) {
    const lone = news.filter((n) => by.has(n.book) && !groups.some((g) => g.what === n.what && g.of.length > 4 && ['added', 'removed', 'back'].includes(g.what)))
    const each = [...new Set(lone.map((n) => n.book))].map((id) => ({ b: by.get(id)!, of: lone.filter((n) => n.book === id) }))
    return (
      <>
        <FirstFew of={each} first={first} what="books">{(some) => (
          <ul className={styles.fresh}>{some.map(({ b, of }) => (
            <li key={b.id}>
              <button type="button" className={styles.newsCover} tabIndex={-1} aria-hidden="true" onClick={() => open(b.id)}><Cover book={b} /></button>
              <span><button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button>{of.map((n) => <small key={n.what}>{happened(n)}</small>)}</span>
            </li>
          ))}</ul>
        )}</FirstFew>
        {groups.filter((g) => g.of.length > 4 && ['added', 'removed', 'back'].includes(g.what)).map((g) => <p key={g.what} className={styles.quiet}>{VERB[g.what]} {plural(g.of.length, 'book')}. {list([...g.of.slice(0, 4).map((n) => n.title), ...(g.of.length > 4 ? [`${g.of.length - 4} more`] : [])])}.</p>)}
      </>
    )
  }
  return <FirstFew of={rows} first={first}>{(some) => <ul className={styles.news}>{some}</ul>}</FirstFew>
}
