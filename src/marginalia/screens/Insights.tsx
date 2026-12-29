import { useMemo, useState } from 'react'
import { dayWords, hours, list, plural } from '../../shared/words'
import { lightOf, useLights } from '../app/lights'
import { useLibrary } from '../app/state'
import { NewsList, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { ForeEdge } from '../components/ForeEdge'
import { dress } from '../components/Shelf'
import type { Book, Genre, Period, Type } from '../domain'
import { doneBy, finishedOf, howYouRead, interestsOf, lasting, monthsOf, putDown, rateOf, returnedTo, standsOut, untried, yearSoFar, type By } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { countUp, lastTouched, paceOf, pagesOf, secsFor, statusOf, type Filter } from '../lib/shelf'
import styles from '../styles/ui.module.css'

interface Going { open: (id: string) => void; browse: (f: Partial<Filter>) => void }
/** What you read, how far you are, where your interest is, how you go about it, and what each reading of the Kobo found. */
export function Insights({ open, browse }: Going) {
  const { lib, today } = useLibrary()
  const done = finishedOf(lib)
  const secs = lib.books.reduce((n, b) => n + b.secsRead, 0)
  const how = howYouRead(lib, today)
  if (!lib.books.length) return <><h1 className={styles.title}>Insights</h1><p className={styles.empty}>Once the Kobo has been read, this is where you see what you read, how far you are, and where your interests lie.</p></>
  return (
    <>
      <h1 className={styles.title}>Insights</h1>
      <p className={styles.lead}>{plural(done.length, 'book')} finished, {plural(lib.notes.length, 'passage')} marked{secs > 3600 && `, ${hours(Math.round(secs / 3600) * 3600)} of reading by the Kobo’s clock`}.</p>
      <TheYear open={open} />
      <UnderWay open={open} browse={browse} />
      <Interests browse={browse} open={open} />
      {how.length > 0 && <Section title="How you read"><ul className={styles.sentences}>{how.map((x) => <li key={x}>{x}</li>)}</ul></Section>}
      <Finished open={open} />
      <Readings open={open} />
    </>
  )
}

const monthName = (key: string, how: 'short' | 'long') => new Date(`${key}-15T12:00:00`).toLocaleDateString('en-GB', { month: how, ...(how === 'long' ? { year: 'numeric' } : {}) })
/** The tallest pile, and how far a small one is blown up. */
const [TALLEST, MOST] = [170, 2]
/** Twelve months, each a pile of the books you finished in it, as thick as they are long. */
function TheYear({ open }: { open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  useLights()
  const months = useMemo(() => monthsOf(lib, today), [lib, today])
  const so = yearSoFar(lib, today)
  const [chosen, setChosen] = useState<string | null>(null)
  const last = [...months].reverse().find((m) => m.books.length)
  if (!last) return <Section title="The last twelve months"><p className={styles.quiet}>Nothing with a date yet. A book counts from the day the Kobo says it was finished.</p></Section>
  const at = months.find((m) => m.key === chosen) ?? last
  const thick = (b: Book) => Math.max(7, Math.min(28, 5 + (pagesOf(b) ?? 250) * 0.036))
  const most = Math.max(...months.map((m) => m.books.reduce((n, b) => n + thick(b) + 1, 0)))
  const k = Math.min(MOST, TALLEST / most)
  const n = months.reduce((x, m) => x + m.books.length, 0)
  const diff = so.before === null ? 0 : so.n - so.before
  return (
    <Section title="The last twelve months" side={<span className={styles.count}>{plural(n, 'book')}</span>}>
      <p className={styles.headline}><b>{so.n}</b> <span>{so.n === 1 ? 'book' : 'books'} finished in {so.year}{so.before !== null && (diff === 0 ? ', as many as by this day last year' : `, ${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than by this day last year`)}</span></p>
      <ol className={styles.piles} style={{ '--tallest': `${Math.ceil(most * k) + 26}px` } as React.CSSProperties}>
        {months.map((m) => (
          <li key={m.key}>
            <button type="button" aria-pressed={m === at} disabled={!m.books.length} onClick={() => setChosen(m.key)} aria-label={`${monthName(m.key, 'long')}: ${m.books.length ? `${plural(m.books.length, 'book')}, ${list(m.books.map((b) => b.title))}` : 'nothing finished'}`} title={m.books.map((b) => b.title).reverse().join('\n') || undefined}>
              {m.books.length > 0 && <b>{m.books.length}</b>}
              {[...m.books].reverse().map((b) => <i key={b.id} style={{ height: `${Math.max(3, thick(b) * k)}px`, ...dress(b, lightOf(b)) } as React.CSSProperties} />)}
            </button>
            <span>{monthName(m.key, 'short')}</span>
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
  // They share the same evenings: the whole of what is left, not each as if the others weren't there.
  const left = now.reduce((n, b) => n + (secsFor(b, pace.wpm, true) ?? 0), 0)
  return (
    <Section title="Under way" side={<span className={styles.count}>{now.length}</span>}>
      <ul className={styles.way}>
        {now.slice(0, 6).map((b) => {
          const secs = secsFor(b, pace.wpm, true)
          const by = rate && secs ? doneBy(secs, rate, today) : undefined
          return (
            <li key={b.id}>
              <button type="button" className={styles.wayCover} onClick={() => open(b.id)} tabIndex={-1} aria-hidden="true"><Cover book={b} /></button>
              <div>
                <p><button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button><b>{b.percent}%</b></p>
                <ForeEdge book={b} notes={[]} small />
                <small>{[secs && `About ${hours(Math.max(600, Math.round(secs / 600) * 600))} left`, by && `done around ${dayAhead(by, today)} if it’s the only one`, `last read ${dayWords(lastTouched(b), today)}`].filter(Boolean).join(', ')}</small>
              </div>
            </li>
          )
        })}
      </ul>
      {rate && now.length > 1 && left > 0 && <p className={styles.quiet}>All {now.length} of them would take you about {lasting(left, rate)}.</p>}
      {down.length > 0 && <p className={styles.quiet}>Begun, and not touched for two months or more: {list(down.slice(0, 4).map((b) => `${b.title} (${b.percent}%)`))}{down.length > 4 ? ` and ${down.length - 4} more` : ''}. <button type="button" className={styles.link} onClick={() => browse({ status: 'reading' })}>See all you’ve begun</button></p>}
    </Section>
  )
}
const dayAhead = (day: string, today: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })

const BYS: Record<By, string> = { genre: 'Genre', type: 'Type', period: 'When written' }
/** Per genre, type or period: what you have, what of it you read, what you loved and what you marked. */
function Interests({ browse, open }: Going) {
  const { lib } = useLibrary()
  const [by, setBy] = useState<By>('genre')
  const [all, setAll] = useState(false)
  const xs = useMemo(() => interestsOf(lib, by), [lib, by])
  const [says, back, fresh] = useMemo(() => [standsOut(lib), returnedTo(lib), untried(lib)], [lib])
  const counts = useMemo(() => countUp(lib.books.filter((b) => !b.gone)), [lib])
  const most = Math.max(1, ...xs.map((x) => x.have))
  const shown = all || by === 'period' ? xs : xs.slice(0, 10)
  const pick = (name: string) => browse(by === 'genre' ? { genre: name as Genre } : by === 'type' ? { type: name as Type } : { period: name as Period })
  return (
    <Section title="Where your interests are" side={<span className={styles.by} role="group" aria-label="By">{(Object.keys(BYS) as By[]).map((x) => <button key={x} type="button" aria-pressed={by === x} onClick={() => { setBy(x); setAll(false) }}>{BYS[x]}</button>)}</span>}>
      {says.length > 0 && <ul className={styles.sentences}>{says.map((x) => <li key={x}>{x}</li>)}</ul>}
      <p className={styles.key} aria-hidden="true"><i data-read="" /> read <i /> still to read</p>
      <ul className={styles.interests}>
        {shown.map((x) => (
          <li key={x.name}>
            <button type="button" onClick={() => pick(x.name)} aria-label={`${x.name}: ${x.read} of ${x.have} read${x.loved ? `, ${x.loved} loved` : ''}${x.marks ? `, ${plural(x.marks, 'mark')}` : ''}`}>
              <span>{x.name}</span>
              <i style={{ width: `${(x.have / most) * 100}%` }}><i style={{ width: `${(x.read / x.have) * 100}%` }} /></i>
              <b>{x.read} of {x.have}</b>
              <small>{[x.loved && `${x.loved} loved`, x.marks && plural(x.marks, 'mark')].filter(Boolean).join(', ')}</small>
            </button>
          </li>
        ))}
      </ul>
      {xs.length > shown.length && <p className={styles.actions}><button type="button" className={styles.small} onClick={() => setAll(true)}>All {xs.length}</button></p>}
      {by === 'period' && counts.undated > 0 && <p className={styles.actions}><button type="button" className={styles.link} onClick={() => browse({ only: 'undated' })}>{counts.undated} with no sure date</button></p>}
      {by !== 'period' && counts.unsorted > 0 && <p className={styles.actions}><button type="button" className={styles.link} onClick={() => browse({ only: 'unsorted' })}>{counts.unsorted} not sorted yet</button></p>}
      <div className={styles.columns}>
        {back.length > 0 && <div className={styles.aside}><h3>Authors you came back to</h3><ul>{back.slice(0, 6).map(({ author, books }) => <li key={author}><b>{author.split(', ')[0]}</b> <span>{books.slice(0, 3).map((b, i) => <span key={b.id}>{i > 0 && ', '}<button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button></span>)}{books.length > 3 && ` and ${books.length - 3} more`}</span></li>)}</ul></div>}
        {fresh.length > 0 && <div className={styles.aside}><h3>On the Kobo, and not tried</h3><ul>{fresh.slice(0, 6).map((x) => <li key={x.name}><button type="button" className={styles.link} onClick={() => browse({ genre: x.name })}>{x.name}</button> <span>{plural(x.n, 'book')}, none finished</span></li>)}</ul></div>}
      </div>
    </Section>
  )
}

/** Everything you finished, year by year. */
function Finished({ open }: { open: (id: string) => void }) {
  const { lib } = useLibrary()
  const [all, setAll] = useState(false)
  const years = new Map<string, Book[]>()
  for (const b of finishedOf(lib)) { const y = b.finished?.slice(0, 4) ?? ''; years.set(y, [...(years.get(y) ?? []), b]) }
  const of = [...years].sort(([a], [b]) => b.localeCompare(a))
  if (!of.length) return null
  return (
    <Section title="Everything you finished">
      {(all ? of : of.slice(0, 2)).map(([y, books]) => (
        <div key={y} className={styles.shelfYear}>
          <h3>{y || 'Some other time'} <span className={styles.count}>{books.length}</span></h3>
          <ul className={styles.row} data-wrap>{books.sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? '')).map((b) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button></li>)}</ul>
        </div>
      ))}
      {of.length > 2 && !all && <button type="button" className={styles.plain} onClick={() => setAll(true)}>The years before</button>}
    </Section>
  )
}
/** Each time the Kobo was read, stamped on a slip as a library stamps one. */
function Readings({ open }: { open: (id: string) => void }) {
  const { lib, today } = useLibrary()
  const [all, setAll] = useState(false)
  const past = all ? lib.past : lib.past.slice(0, 5)
  return (
    <Section title="Each time the Kobo was read" id="readings">
      {!lib.past.length && <p className={styles.quiet}>Nothing yet. This is kept on the computer that reads the Kobo.</p>}
      {lib.past.length > 0 && (
        <ol className={styles.slip}>
          {past.map((r) => {
            const day = dayOf(new Date(r.at))
            return <li key={r.at}><h3><time dateTime={day}>{new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</time></h3>{r.first ? <p className={styles.quiet}>The first time: {plural(r.books, 'book')} and {plural(r.notes, 'note')}.</p> : r.news.length ? <NewsList news={r.news} books={lib.books} open={open} /> : <p className={styles.quiet}>{day === today ? 'Nothing new since the time before.' : 'Nothing new.'}</p>}</li>
          })}
        </ol>
      )}
      {lib.past.length > past.length && <button type="button" className={styles.plain} onClick={() => setAll(true)}>Show all {lib.past.length}</button>}
    </Section>
  )
}
