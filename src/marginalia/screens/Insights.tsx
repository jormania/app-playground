import { useMemo, useState } from 'react'
import { hours, list, plural } from '../../shared/words'
import { lightOf, useLights } from '../app/lights'
import { useLibrary } from '../app/state'
import { FirstFew, NewsList, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { ForeEdge } from '../components/ForeEdge'
import { LookUp } from '../components/LookUp'
import { dress } from '../components/Shelf'
import type { Book, Genre, Period, Type } from '../domain'
import { atAGlance, finishedOf, fullest, genreName, howYouRead, interestsOf, lasting, monthsOf, oneByOne, putDown, rateOf, returnedTo, standsOut, unknownOf, untried, type By, type Figure } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { lastTouched, paceOf, pagesOf, roundTime, secsFor, statusOf, type Filter } from '../lib/shelf'
import styles from '../styles/ui.module.css'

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
      <Interests browse={browse} />
      <Taste browse={browse} open={open} />
      <UnderWay open={open} browse={browse} />
      {(how.figures.length > 0 || how.ends) && <Section title="Your pace"><Figures of={how.figures} />{how.ends && <p className={styles.lead}>{how.ends}</p>}</Section>}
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
  if (!last) return <Section title="The last twelve months"><p className={styles.quiet}>No dates yet. Books show up here by the day you finished them on the Kobo.</p></Section>
  const at = months.find((m) => m.key === chosen) ?? last
  const thick = (b: Book) => Math.max(7, Math.min(28, 5 + (pagesOf(b) ?? 250) * 0.036))
  const most = Math.max(...months.map((m) => m.books.reduce((n, b) => n + thick(b) + 1, 0)))
  const k = Math.min(MOST, TALLEST / most)
  return (
    <Section title="The last twelve months">
      <p className={styles.lead}>{fullest(months) ?? 'Each block is a book you finished, as thick as it is long.'}</p>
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
  const { days, whole } = oneByOne(now, pace.wpm, rate, today)
  return (
    <Section title="What you’re reading">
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
/** Per genre, type or period: what you have, what of it you read, what you loved and what you marked. */
function Interests({ browse }: Pick<Going, 'browse'>) {
  const { lib } = useLibrary()
  const [by, setBy] = useState<By>('genre')
  const xs = useMemo(() => interestsOf(lib, by), [lib, by])
  const { most: says } = useMemo(() => standsOut(lib), [lib])
  const [read, unknown] = [finishedOf(lib).length, unknownOf(lib, by)]
  const most = Math.max(1, ...xs.map((x) => x.have))
  const pick = (name: string) => browse(by === 'genre' ? { genre: name as Genre } : by === 'type' ? { type: name as Type } : { period: name as Period })
  return (
    <Section title="Your interests">
      {says && <p className={styles.lead}>{says}</p>}
      <div className={styles.sorted}>
        <p className={styles.by} role="group" aria-label="Your interests by">By {(Object.keys(BYS) as By[]).map((x) => <button key={x} type="button" aria-pressed={by === x} onClick={() => setBy(x)}>{BYS[x]}</button>)}</p>
        <p className={styles.key} aria-hidden="true"><i data-read="" /> read <i /> still to read</p>
      </div>
      <FirstFew key={by} of={xs} first={by === 'period' ? 20 : 6}>{(some) => <ul className={styles.interests}>
        {some.map((x) => (
          <li key={x.name}>
            <button type="button" onClick={() => pick(x.name)} aria-label={`${x.name}: ${x.read} of ${x.have} read${x.loved ? `, ${x.loved} loved` : ''}${x.marks ? `, ${plural(x.marks, 'mark')}` : ''}`}>
              <span>{by === 'genre' ? genreName(x.name) : x.name}</span>
              <i style={{ width: `${(x.have / most) * 100}%` }}><i style={{ width: `${(x.read / x.have) * 100}%` }} /></i>
              <b>{x.read} of {x.have}</b>
              <small>{x.loved ? `${x.loved} loved` : ''}</small>
            </button>
          </li>
        ))}
      </ul>}</FirstFew>
      {unknown > 0 && read >= 5 && (
        <>
          <p className={styles.quiet} data-over="">{unknown} of your {read} finished books {unknown > 1 ? 'aren’t' : 'isn’t'} counted here, because the app doesn’t know {unknown > 1 ? 'their' : 'its'} {BYS[by]} yet. <button type="button" className={styles.link} onClick={() => browse(by === 'period' ? { only: 'undated', status: 'finished' } : { only: 'unsorted', status: 'finished' })}>See which</button></p>
          <LookUp />
        </>
      )}
    </Section>
  )
}

/** What you loved, whom you came back to, and what you haven't tried. */
function Taste({ browse, open }: Going) {
  const { lib } = useLibrary()
  const [{ taste }, back, fresh] = useMemo(() => [standsOut(lib), returnedTo(lib), untried(lib)], [lib])
  const loved = lib.books.filter((b) => b.mine.verdict === 'loved' && !b.dropped).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
  if (!taste.length && !loved.length && !back.length && !fresh.length) return null
  return (
    <Section title="Your taste">
      {taste.length > 0 && <p className={styles.lead}>{taste.join(' ')}</p>}
      {loved.length > 0 && <div className={styles.part}><h3>Books you loved</h3><Covers of={loved} open={open} /></div>}
      {(back.length > 0 || fresh.length > 0) && (
        <div className={styles.columns}>
          {back.length > 0 && <div className={styles.aside}><h3>Authors you came back to</h3><ul>{back.slice(0, 6).map(({ author, books }) => <li key={author}><b>{author.split(', ')[0]}</b> <span>{books.slice(0, 3).map((b, i) => <span key={b.id}>{i > 0 && ', '}<button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button></span>)}{books.length > 3 && ` and ${books.length - 3} more`}</span></li>)}</ul></div>}
          {fresh.length > 0 && <div className={styles.aside}><h3>Genres you haven’t tried yet</h3><ul>{fresh.slice(0, 6).map((x) => <li key={x.name}><button type="button" className={styles.link} onClick={() => browse({ genre: x.name })}>{genreName(x.name)}</button> <span>{plural(x.n, 'book')} waiting</span></li>)}</ul></div>}
        </div>
      )}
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
    <Section title="Books you’ve finished">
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
    <Section title="Updates from your Kobo">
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
