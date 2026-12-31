import { useMemo } from 'react'
import { Award, BookOpen, Bookmark, Clock, Highlighter, RotateCcw, Sparkles } from 'lucide-react'
import { Leds } from '../../collection/bits'
import { useLibrary } from '../app/state'
import type { News } from '../domain'
import type { Figure } from '../lib/insights'
import { awards } from '../lib/prizes'
import { lastCopies, type Recap, type Step } from '../lib/recap'
import { hours, plural } from '../../shared/words'
import { Figures, FirstFew } from './bits'
import { BookRow } from './BookRow'
import { Cover } from './Cover'
import styles from '../styles'

/** Under each heading, before you ask for the rest: on a phone it is one row of covers. */
const FIRST = 3
/** The few numbers it comes down to. What there was none of isn't mentioned. */
const inShort = (r: Recap): Figure[] => [
  r.secs >= 60 && { n: hours(r.secs), of: 'of reading' }, r.finished > 0 && { n: String(r.finished), of: `${r.finished === 1 ? 'book' : 'books'} finished` },
  r.marks > 0 && { n: String(r.marks), of: `${r.marks === 1 ? 'passage' : 'passages'} marked` }, r.came > 0 && { n: String(r.came), of: `new ${r.came === 1 ? 'book' : 'books'}` },
].filter((x): x is Figure => !!x)

/**
 * What happened between two readings of the Kobo, each kind of thing under its own heading: what you finished, how far
 * you got in the rest, then what came and what went. The front page has the last time, with its numbers; History has
 * every time.
 */
export function WhatsNew({ of: r, open, short }: { of: Recap; open: (id: string) => void; /** Without the numbers. */ short?: boolean }) {
  const { lib } = useLibrary()
  const { left, extra } = useMemo(() => lastCopies(lib.books, r.removed), [lib.books, r.removed])
  const is = (...what: Step['what'][]) => r.read.filter((s) => what.includes(s.what))
  const parts = [['Finished', is('finished')], ['How far you got', is('started', 'again', 'moved')], ['Where you marked something', is('noted')]] as const
  const books = [['New on your Kobo', r.added], ['Back on your Kobo', r.back], ['No longer on your Kobo', left], ['Extra copy removed', extra]] as const
  return (
    <>
      {!short && <Figures of={inShort(r)} />}
      <div className={styles.happened}>
        {parts.filter(([, xs]) => xs.length).map(([name, xs]) => (
          <div key={name}><h3>{name}</h3><FirstFew of={xs} first={FIRST} spare={0} what="books">{(some) => <ul className={styles.way} data-one="">{some.map((s) => <OneStep key={s.book} s={s} open={open} />)}</ul>}</FirstFew></div>
        ))}
        {books.some(([, xs]) => xs.length) && <div className={styles.andGone}>{books.filter(([, xs]) => xs.length).map(([name, xs]) => <div key={name}><h3>{name}</h3><Those of={xs} open={open} /></div>)}</div>}
      </div>
    </>
  )
}
function OneStep({ s, open }: { s: Step; open: (id: string) => void }) {
  const { lib } = useLibrary()
  const won = useMemo(() => awards(lib).get(s.book)?.says, [lib, s.book])
  const far = s.what === 'finished' || s.to === undefined ? undefined : s.from !== undefined && s.from !== s.to ? <>{s.from}%<span aria-hidden="true"> → </span><span className={styles.unseen}> to </span>{s.to}%</> : `${s.to}%`
  return (
    <BookRow
      book={lib.books.find((b) => b.id === s.book)} title={s.title} far={far} open={open}
      facts={[
        s.added && [Sparkles, 'New on your Kobo'], !!s.added && !!won && [Award, won], s.what === 'started' && s.from === 0 && [BookOpen, 'Just started'], s.what === 'again' && [RotateCcw, 'Reading it again'], s.secs >= 60 && [Clock, `${hours(s.secs)} of reading`],
        s.marks > 0 && [Highlighter, `${plural(s.marks, 'passage')} marked`], !!s.chapter && s.what !== 'finished' && [Bookmark, `Now in “${s.chapter}”`],
      ]}
    >{s.to !== undefined && <Leds part={s.to / 100} from={Math.min(s.from ?? 0, s.to) / 100} />}</BookRow>
  )
}
/** Books that came or went, by their covers. */
function Those({ of, open }: { of: News[]; open: (id: string) => void }) {
  const { lib } = useLibrary()
  const won = useMemo(() => awards(lib), [lib])
  return (
    <FirstFew of={of} first={FIRST} spare={0} what="books">{(some) => (
      <ul className={styles.came}>
        {some.map((n) => { const b = lib.books.find((x) => x.id === n.book); return <li key={n.book}>{b ? <button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button> : <b>{n.title}</b>}{(n.author || n.said) && <small>{n.said || n.author.split(', ')[0]}</small>}{b && !b.gone && won.has(n.book) && <small data-won=""><Award size={13} aria-hidden /> {won.get(n.book)!.says}</small>}</li> })}
      </ul>
    )}</FirstFew>
  )
}
