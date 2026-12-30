import { BookCheck, BookOpen, CalendarDays, Gauge, Heart, Shapes, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dayWords, hours, list, plural } from '../../shared/words'
import { lightOf, useLights } from '../app/lights'
import { useLibrary } from '../app/state'
import { FirstFew, NewsList, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { ForeEdge } from '../components/ForeEdge'
import { LookUp } from '../components/LookUp'
import { dress } from '../components/Shelf'
import type { Book } from '../domain'
import { atAGlance, finishedOf, fullest, genreName, howYouRead, interestsOf, lasting, monthsOf, oneByOne, putDown, rateOf, standsOut, unknownOf, type By, type Figure } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { lastTouched, paceOf, pagesOf, roundTime, secsFor, statusOf, type Filter } from '../lib/shelf'
import { BookLines, Twisty } from '../components/Twisty'
import styles from '../styles'

interface Going { open: (id: string) => void; browse: (f: Partial<Filter>) => void }
/** What says most about your reading first; then your year, what you're in, your interests and your pace, each with more behind it. */
export function Insights({ open, browse }: Going) {
  const { lib, today } = useLibrary()
  const how = howYouRead(lib, today)
  if (!lib.books.length) return <><h1 className={styles.title}>Insights</h1><p className={styles.empty}>Read your Kobo first. Then you’ll see here what you’ve read, how far along you are and what you like most.</p></>
  return (
    <>
      <h1 className={styles.title}>Insights</h1>
      <Figures of={atAGlance(lib, today)} main />
      <TheYear open={open} />
      <Finished open={open} />
      <Interests open={open} browse={browse} />
      <Taste open={open} />
      <UnderWay open={open} browse={browse} />
      {(how.figures.length > 0 || how.ends) && <Section title="Your pace" icon={Gauge}><Figures of={how.figures} />{how.ends && <p className={styles.lead}>{how.ends}</p>}</Section>}
      <Readings open={open} />
    </>
  )
}
const Figures = ({ of, main }: { of: Figure[]; main?: boolean }) => (of.length ? <ul className={styles.figures} data-main={main || undefined}>{of.map((f) => <li key={f.of}><b>{f.n}</b> <span>{f.of}</span>{f.more && <small>{f.more}</small>}</li>)}</ul> : null)

const monthName = (key: string, how: 'short' | 'long') => new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: how, ...(how === 'long' ? { year: 'numeric' } : {}) })
/** The tallest pile, and how far a small one is blown up. */
const [TALLEST, MOST] = [170, 2]
/** Twelve months, each a pile of the books you finished in it, as thick as they are long. */
function TheYear({ open }: { open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  useLights()
  const months = useMemo(() => monthsOf(lib, today), [lib, today])
  const [chosen, setChosen] = useState<string | null>(null)
  const last = [...months].reverse().find((m) => m.books.length)
  if (!last) return <Section title="The last twelve months" icon={CalendarDays}><p className={styles.quiet}>No dates yet. Books show up here by the day you finished them on the Kobo.</p></Section>
  const at = months.find((m) => m.key === chosen) ?? last
  const thick = (b: Book) => Math.max(7, Math.min(28, 5 + (pagesOf(b) ?? 250) * 0.036))
  const most = Math.max(...months.map((m) => m.books.reduce((n, b) => n + thick(b) + 1, 0)))
  const k = Math.min(MOST, TALLEST / most)
  return (
    <Section title="The last twelve months" icon={CalendarDays}>
      <p className={styles.lead}>{fullest(months) ?? 'Each block is a book you finished, as thick as it is long.'}</p>
      <ol className={styles.piles} style={{ '--tallest': `${Math.ceil(most * k) + 26}px` } as React.CSSProperties}>
        {months.map((m) => (
          <li key={m.key}>
            <button type="button" aria-pressed={m === at} disabled={!m.books.length} onClick={() => setChosen(m.key)} aria-label={`${monthName(m.key, 'long')}: ${m.books.length ? `${plural(m.books.length, 'book')}, ${list(m.books.map((b) => b.title))}` : 'nothing finished'}`} title={m.books.map((b) => b.title).reverse().join('\n') || undefined}>
              {m.books.length > 0 && <b>{m.books.length}</b>}
              {[...m.books].reverse().map((b) => <i key={b.id} style={{ height: `${Math.max(3, thick(b) * k)}px`, ...dress(b, lightOf(b)) } as React.CSSProperties} />)}
            </button>
            <span>{monthName(m.key, 'short').slice(0, 3)}</span>
          </li>
        ))}
      </ol>
      <div className={styles.pileOf} aria-live="polite">
        <h3>{monthName(at.key, 'long')}</h3>
        <ul className={styles.row} data-wrap>{at.books.map((b) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button></li>)}</ul>
      </div>
    </Section>
  )
}

/** What you are in, how far, and when you'd be done with it. */
function UnderWay({ open, browse }: Going) {
  const { lib, today } = useLibrary()
  const [rate, pace] = [rateOf(lib, today), paceOf(lib.books)]
  const begun = lib.books.filter((b) => !b.gone && statusOf(b) === 'reading').sort((a, b) => lastTouched(b).localeCompare(lastTouched(a)))
  const [now, down] = [begun.filter((b) => !putDown(b, today)), begun.filter((b) => putDown(b, today))]
  if (!begun.length) return null
  const { days, whole } = oneByOne(now, pace.wpm, rate, today)
  return (
    <Section title="What you’re reading" icon={BookOpen}>
      {rate && now.length > 1 && whole && <p className={styles.lead}>Read one after the other, {now.length === 2 ? 'both' : `all ${now.length}`} would take you about {lasting(whole, rate)}.</p>}
      <FirstFew of={now} first={3}>{(some) => <ul className={styles.way}>
        {some.map((b) => {
          const secs = secsFor(b, pace.wpm, true)
          const by = days.get(b.id)
          return (
            <li key={b.id}>
              <button type="button" className={styles.wayCover} onClick={() => open(b.id)} tabIndex={-1} aria-hidden="true"><Cover book={b} /></button>
              <div>
                <p><button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button><b>{b.percent}%</b></p>
                <ForeEdge book={b} notes={[]} small />
                <small>{[secs && `About ${hours(roundTime(secs))} left`, by && `done around ${dayAhead(by, today)}`].filter(Boolean).join(', ')}</small>
              </div>
            </li>
          )
        })}
      </ul>}</FirstFew>
      {down.length > 0 && <p className={styles.quiet} data-over="">You haven’t opened {down.length === 1 ? 'this one' : `these ${down.length}`} in two months or more: {list(down.slice(0, 3).map((b) => b.title))}{down.length > 3 ? ` and ${down.length - 3} more` : ''}. <button type="button" className={styles.link} onClick={() => browse({ status: 'reading' })}>See them all</button></p>}
    </Section>
  )
}
const dayAhead = (day: string, today: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })

const BYS: Record<By, string> = { genre: 'genre', type: 'form', period: 'period' }
/** What you finished, by genre, form or period. A press shows which books they were, right there. */
function Interests({ open, browse }: Going) {
  const { lib, today } = useLibrary()
  const [by, setBy] = useState<By>('genre')
  const xs = useMemo(() => interestsOf(lib, by), [lib, by])
  const [read, unknown] = [finishedOf(lib).length, unknownOf(lib, by)]
  if (!read) return null
  const most = Math.max(1, ...xs.map((x) => x.books.length))
  return (
    <Section title="Your interests" icon={Shapes}>
      <p className={styles.by} role="group" aria-label="Books you’ve finished, by">By {(Object.keys(BYS) as By[]).map((x) => <button key={x} type="button" aria-pressed={by === x} onClick={() => setBy(x)}>{BYS[x]}</button>)}</p>
      <FirstFew key={by} of={xs} first={by === 'period' ? 20 : 6}>{(some) => <ul className={styles.interests}>
        {some.map((x) => (
          <Twisty key={x.name} head={<>
            <span>{by === 'genre' ? genreName(x.name) : x.name}</span>
            <i aria-hidden="true"><i style={{ width: `${(x.books.length / most) * 100}%` }} /></i>
            <b>{plural(x.books.length, 'book')}</b>
            <small>{x.loved ? `${x.loved} loved` : ''}</small>
          </>}>
            <BookLines books={x.books} open={open} say={(b) => { const on = b.finished && `finished ${dayWords(b.finished, today)}`; return [b.author.split(', ')[0], on].filter(Boolean).join(', ') }} />
          </Twisty>
        ))}
      </ul>}</FirstFew>
      {unknown > 0 && (read >= 5 || !xs.length) && (
        <>
          <p className={styles.quiet} data-over="">{unknown} of your {read} finished books {unknown > 1 ? 'aren’t' : 'isn’t'} counted here, because the app doesn’t know {unknown > 1 ? 'their' : 'its'} {BYS[by]} yet. <button type="button" className={styles.link} onClick={() => browse(by === 'period' ? { only: 'undated', status: 'finished' } : { only: 'unsorted', status: 'finished' })}>See which</button></p>
          <LookUp />
        </>
      )}
    </Section>
  )
}

/** What you loved. */
function Taste({ open }: Pick<Going, 'open'>) {
  const { lib } = useLibrary()
  const taste = useMemo(() => standsOut(lib), [lib])
  const loved = lib.books.filter((b) => b.mine.verdict === 'loved' && !b.dropped).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
  if (!taste.length && !loved.length) return null
  return (
    <Section title="Your taste" icon={Heart}>
      {taste.length > 0 && <p className={styles.lead}>{taste.join(' ')}</p>}
      {loved.length > 0 && <div className={styles.part}><h3>Books you loved</h3><Covers of={loved} open={open} /></div>}
    </Section>
  )
}
const Covers = ({ of, open }: { of: readonly Book[]; open: (id: string) => void }) => <FirstFew of={of} first={12}>{(some) => <ul className={styles.row} data-wrap>{some.map((b) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button></li>)}</ul>}</FirstFew>

/** Everything you finished, a year at a time. */
function Finished({ open }: { open: (id: string) => void }) {
  const { lib } = useLibrary()
  const [chosen, setChosen] = useState<string | null>(null)
  const by = new Map<string, Book[]>()
  for (const b of finishedOf(lib)) { const y = b.finished?.slice(0, 4) ?? ''; by.set(y, [...(by.get(y) ?? []), b]) }
  const years = [...by.keys()].sort((a, b) => b.localeCompare(a))
  if (!years.length) return null
  const year = chosen !== null && by.has(chosen) ? chosen : years[0]
  const books = [...by.get(year)!].sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
  return (
    <Section title="Books you’ve finished" icon={BookCheck}>
      {years.length > 1 && <p className={styles.by} role="group" aria-label="The year you finished them">{years.map((y) => <button key={y} type="button" aria-pressed={y === year} onClick={() => setChosen(y)}>{y || 'No date'}</button>)}</p>}
      <p className={styles.quiet} data-count="" aria-live="polite">{year ? `You finished ${plural(books.length, 'book')} in ${year}.` : `The Kobo doesn’t say when you finished ${books.length === 1 ? 'this one' : `these ${books.length}`}.`}</p>
      <Covers key={year} of={books} open={open} />
    </Section>
  )
}
/** Each time the Kobo was read, and what was new. */
function Readings({ open }: { open: (id: string) => void }) {
  const { lib } = useLibrary()
  if (!lib.past.length) return null
  return (
    <Section title="Updates from your Kobo" icon={Sparkles}>
      <FirstFew of={lib.past} first={3}>{(some) => (
        <ol className={styles.log}>
          {some.map((r) => {
            const day = dayOf(new Date(r.at))
            return <li key={r.at}><h3><time dateTime={day}>{new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time></h3>{r.first ? <p className={styles.quiet}>The first time: {plural(r.books, 'book')} and {plural(r.notes, 'note')}.</p> : r.news.length ? <NewsList news={r.news} books={lib.books} open={open} first={4} /> : <p className={styles.quiet}>Nothing new since the time before.</p>}</li>
          })}
        </ol>
      )}</FirstFew>
    </Section>
  )
}
