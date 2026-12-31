import { ArrowRight, BookCheck, BookOpen, CalendarDays, Gauge, Heart, Hourglass, Shapes } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Levels } from '../../collection/Levels'
import { dayWords, hours, list, plural } from '../../shared/words'
import { lightOf, useLights } from '../app/lights'
import { useLibrary } from '../app/state'
import { Figures, FirstFew, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { ForeEdge } from '../components/ForeEdge'
import { LookUp } from '../components/LookUp'
import { dress } from '../components/Shelf'
import type { Book } from '../domain'
import { atAGlance, finishedOf, fullest, genreName, groupsOf, howYouRead, interestsOf, leftAlone, monthsOf, standsOut, unknownOf, type By } from '../lib/insights'
import type { Wish } from '../lib/next'
import { unrated } from '../lib/rate'
import { lastTouched, paceOf, pagesOf, roundTime, secsFor, statusOf, tickedOff, underWay, type Filter } from '../lib/shelf'
import { BookRow } from '../components/BookRow'
import { BookLines } from '../components/Twisty'
import styles from '../styles'

interface Going { open: (id: string) => void; browse: (f: Partial<Filter>) => void; /** To Next, with something in mind already. */ seek: (w: Partial<Wish>) => void }
/** What the years say of you as a reader: the numbers first, then what you finished, your interests and your taste, what you're in and your pace. What just happened is on Reading. */
export function Insights({ open, browse, seek }: Going) {
  const { lib, today } = useLibrary()
  const how = howYouRead(lib, today)
  if (!lib.books.length) return <><h1 className={styles.title}>Insights</h1><p className={styles.empty}>Read your Kobo first. Then you’ll see here what you’ve read, how far along you are and what you like most.</p></>
  return (
    <>
      <h1 className={styles.title}>Insights</h1>
      <Figures of={atAGlance(lib, today)} main />
      <Finished open={open} />
      <Interests open={open} browse={browse} seek={seek} />
      <Taste browse={browse} />
      <LeftOpen open={open} />
      {(how.figures.length > 0 || how.ends) && <Section title="Your pace" icon={Gauge}><Figures of={how.figures} />{how.ends && <p className={styles.lead}>{how.ends}</p>}</Section>}
    </>
  )
}
const monthName = (key: string, how: 'short' | 'long') => new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: how, ...(how === 'long' ? { year: 'numeric' } : {}) })
/** The tallest pile, and how far a small one is blown up. */
const [TALLEST, MOST] = [170, 2]
const thick = (b: Book) => Math.max(7, Math.min(28, 5 + (pagesOf(b) ?? 250) * 0.036))
/** The twelve months up to today, whatever year they are in; then each year there is; then what has no date. */
const LATELY = 'lately'
/**
 * What you finished: twelve months, each a pile of its books as thick as they are long, and their covers below. A month
 * narrows the covers to its own. It was two sections with the same covers in both until 2026-12-30.
 */
function Finished({ open }: { open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  useLights()
  const [chosen, setChosen] = useState<string | null>(null)
  const [month, setMonth] = useState<string | null>(null)
  const lately = useMemo(() => monthsOf(lib, today), [lib, today])
  const all = useMemo(() => finishedOf(lib).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? '')), [lib])
  // Ticked off by hand, several at once: that day isn't when you read them.
  const off = useMemo(() => tickedOff(lib.books), [lib])
  const yearOf = (b: Book) => (off.has(b.id) ? '' : b.finished?.slice(0, 4) ?? '')
  if (!all.length) return null
  const years = [...(lately.some((m) => m.books.length) ? [LATELY] : []), ...[...new Set(all.map(yearOf))].sort((a, b) => b.localeCompare(a))]
  const year = chosen !== null && years.includes(chosen) ? chosen : years[0]
  const months = year === LATELY ? lately : year ? monthsOf(lib, `${year}-12-31`) : []
  const at = months.find((m) => m.key === month && m.books.length)
  const books = year ? [...months].reverse().flatMap((m) => [...m.books].reverse()) : all.filter((b) => !yearOf(b))
  const most = Math.max(1, ...months.map((m) => m.books.reduce((n, b) => n + thick(b) + 1, 0)))
  const k = Math.min(MOST, TALLEST / most)
  const when = year === LATELY ? 'in the last twelve months' : `in ${year}`
  return (
    <Section title="Books you’ve finished" icon={BookCheck}>
      {years.length > 1 && <p className={styles.by} role="group" aria-label="When you finished them">{years.map((y) => <button key={y} type="button" aria-pressed={y === year} onClick={() => { setChosen(y); setMonth(null) }}>{y === LATELY ? 'Last 12 months' : y || 'No date'}</button>)}</p>}
      <p className={styles.lead} aria-live="polite">{year ? `You finished ${plural(books.length, 'book')} ${when}. ${fullest(months) ?? ''}` : `The Kobo doesn’t know when you read ${books.length === 1 ? 'this one' : `these ${books.length}`}.${off.size ? ` ${books.length === off.size ? 'They were' : `${off.size} of them were`} marked as finished several at a time, with no reading time.` : ''}`}</p>
      {months.length > 0 && <ol className={styles.piles} style={{ '--tallest': `${Math.ceil(most * k) + 26}px` } as React.CSSProperties}>
        {months.map((m) => (
          <li key={m.key}>
            <button type="button" aria-pressed={m === at} disabled={!m.books.length} onClick={() => setMonth(m === at ? null : m.key)} aria-label={`${monthName(m.key, 'long')}: ${m.books.length ? `${plural(m.books.length, 'book')}, ${list(m.books.map((b) => b.title))}` : 'nothing finished'}`} title={m.books.map((b) => b.title).reverse().join('\n') || undefined}>
              {m.books.length > 0 && <b>{m.books.length}</b>}
              {[...m.books].reverse().map((b) => <i key={b.id} style={{ height: `${Math.max(3, thick(b) * k)}px`, ...dress(b, lightOf(b)) } as React.CSSProperties} />)}
            </button>
            <span>{monthName(m.key, 'short').slice(0, 3)}</span>
          </li>
        ))}
      </ol>}
      {months.length > 0 && <p className={styles.quiet} data-over="">{at ? <>Only {monthName(at.key, 'long')}. <button type="button" className={styles.link} onClick={() => setMonth(null)}>Show all twelve months</button></> : 'A thicker block is a longer book. Press a month to see only its books.'}</p>}
      <div className={styles.pileOf}><Covers key={`${year} ${at?.key ?? ''}`} of={at ? [...at.books].reverse() : books} open={open} /></div>
    </Section>
  )
}

/** Begun, and not opened for two months or more. What you are reading now is on Today; it stood here too until 2026-12-31. */
function LeftOpen({ open }: Pick<Going, 'open'>) {
  const { lib, today } = useLibrary()
  const pace = paceOf(lib.books)
  const of = underWay(lib.books).filter((b) => leftAlone(b, today))
  if (!of.length) return null
  return (
    <Section title="Not opened in a while" icon={BookOpen}>
      <p className={styles.quiet}>{of.length === 1 ? 'You started this one and haven’t opened it' : 'You started these and haven’t opened them'} for two months or more.</p>
      <FirstFew of={of} first={4} what="books">{(some) => <ul className={styles.way}>
        {some.map((b) => {
          const secs = secsFor(b, pace.wpm, true)
          return <BookRow key={b.id} book={b} title={b.title} far={`${b.percent}%`} open={open} facts={[[CalendarDays, `Last opened ${dayWords(lastTouched(b), today)}`], !!secs && [Hourglass, `About ${hours(roundTime(secs))} left`]]}><ForeEdge book={b} notes={[]} small /></BookRow>
        })}
      </ul>}</FirstFew>
    </Section>
  )
}

const BYS: Record<By, string> = { genre: 'genre', type: 'form', period: 'period' }
/** What you finished, by genre, form or period. A press shows which books they were, right there. */
function Interests({ open, browse, seek }: Going) {
  const { lib, today } = useLibrary()
  const [by, setBy] = useState<By>('genre')
  const xs = useMemo(() => interestsOf(lib, by), [lib, by])
  const waits = useMemo(() => new Set(lib.books.filter((b) => !b.gone && statusOf(b) === 'unread').flatMap((b) => groupsOf(b, by))), [lib.books, by])
  const [read, unknown] = [finishedOf(lib).length, unknownOf(lib, by)]
  if (!read) return null
  return (
    <Section title="Your interests" icon={Shapes}>
      <p className={styles.by} role="group" aria-label="Books you’ve finished, by">By {(Object.keys(BYS) as By[]).map((x) => <button key={x} type="button" aria-pressed={by === x} onClick={() => setBy(x)}>{BYS[x]}</button>)}</p>
      <FirstFew key={by} of={xs} first={by === 'period' ? 20 : 8}>{(some) => (
        <Levels
          wide most={Math.max(...xs.map((x) => x.books.length))}
          of={some.map((x) => ({ id: x.name, name: by === 'genre' ? genreName(x.name) : x.name, n: x.books.length, aloud: plural(x.books.length, 'book'), mine: { n: x.loved, says: `${x.loved} loved` } }))}
          inside={(name) => <><BookLines books={xs.find((x) => x.name === name)!.books} open={open} say={(b) => { const on = b.finished && `finished ${dayWords(b.finished, today)}`; return [b.author.split(', ')[0], on].filter(Boolean).join(', ') }} />{waits.has(name) && <p className={styles.onward}><button type="button" className={styles.go} onClick={() => seek({ [by]: name })}>Find another one to read <ArrowRight size={16} aria-hidden /></button></p>}</>}
        />
      )}</FirstFew>
      {unknown > 0 && (read >= 5 || !xs.length) && (
        <>
          <p className={styles.quiet} data-over="">{unknown} of your {read} finished books {unknown > 1 ? 'aren’t' : 'isn’t'} counted here, because the app doesn’t know {unknown > 1 ? 'their' : 'its'} {BYS[by]} yet. <button type="button" className={styles.link} onClick={() => browse(by === 'period' ? { only: 'undated', status: 'finished' } : { only: 'unsorted', status: 'finished' })}>See which</button></p>
          <LookUp />
        </>
      )}
    </Section>
  )
}

/** What stands out, with a way to the books you loved: their covers were here, and are mostly those above. */
function Taste({ browse }: Pick<Going, 'browse'>) {
  const { lib } = useLibrary()
  const taste = useMemo(() => standsOut(lib), [lib])
  // As many as Books will show, which leaves out those no longer on the Kobo.
  const loved = lib.books.filter((b) => b.mine.verdict === 'loved' && !b.dropped && !b.gone).length
  const waiting = unrated(lib).length
  if (!taste.length && !loved && !waiting) return null
  return (
    <Section title="Your taste" icon={Heart}>
      {taste.length > 0 && <ul className={styles.says}>{taste.map((t) => <li key={t}>{t}</li>)}</ul>}
      {loved > 0 && <p className={taste.length ? styles.after : undefined}><button type="button" className={styles.go} onClick={() => browse({ only: 'loved' })}>See the {loved === 1 ? 'book' : `${loved} books`} you loved <ArrowRight size={16} aria-hidden /></button></p>}
      {waiting > 0 && <p className={taste.length || loved ? undefined : styles.quiet}>{!taste.length && !loved && 'You haven’t said yet what you thought of the books you’ve finished. '}<a className={styles.go} href="#/rate">{waiting === 1 ? 'Rate the last one you finished' : `Rate the ${waiting} you haven’t yet`} <ArrowRight size={16} aria-hidden /></a></p>}
    </Section>
  )
}
const InRows = ({ of, open }: { of: readonly Book[]; open: (id: string) => void }) => <ul className={styles.row} data-wrap>{of.map((b) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button></li>)}</ul>
const Covers = ({ of, open }: { of: readonly Book[]; open: (id: string) => void }) => <FirstFew of={of} first={12}>{(some) => <InRows of={some} open={open} />}</FirstFew>
