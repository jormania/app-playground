import { useMemo, useState } from 'react'
import { BackupReminder } from '../../shared/BackupReminder'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { dayWords, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { BookCard } from '../components/BookCard'
import { NewsList, ReadButton, Section } from '../components/bits'
import { OpenBook } from '../components/OpenBook'
import { Passage } from '../components/Passage'
import { Shelf, type Stretch } from '../components/Shelf'
import { PERIODS, type Book } from '../domain'
import { periodFor } from '../lib/kinds'
import { dayOf } from '../lib/merge'
import { atYear, countUp, lastTouched, paceOf, passageOf, statusOf, type Filter, type Tally } from '../lib/shelf'
import { backupSource } from '../store/backup'
import { connected } from '../store/settings'
import styles from '../styles/ui.module.css'

const ORDERS = { written: 'When written', read: 'Last read', author: 'Author' } as const
type Order = keyof typeof ORDERS
/** A file often knows only the year of its own edition: that says nothing of when a book was written. */
const UNDATED = 'Date not known'
/** The books as they stand on the shelf: from the oldest to the newest, by when each was written. */
function stand(books: Book[], order: Order): Stretch[] {
  if (order === 'written') {
    const by = new Map<string, Book[]>()
    for (const b of books) { const p = periodFor(b) ?? UNDATED; by.set(p, [...(by.get(p) ?? []), b]) }
    return [...PERIODS.map((p) => p.name as string), UNDATED].flatMap((name) => (by.has(name) ? [{ name, books: by.get(name)!.sort((a, b) => atYear(a) - atYear(b) || a.title.localeCompare(b.title)) }] : []))
  }
  if (order === 'author') {
    const last = (b: Book) => b.author.split(', ')[0].split(' ').at(-1) ?? ''
    return [{ name: '', books: [...books].sort((a, b) => last(a).localeCompare(last(b)) || a.title.localeCompare(b.title)) }]
  }
  return [{ name: '', books: [...books].sort((a, b) => lastTouched(b).localeCompare(lastTouched(a))) }]
}

export function Reading({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, showing, sync, store, settings, online } = useLibrary()
  const phone = usePhone()
  const source = useMemo(() => backupSource(store, () => {}), [store])
  const books = useMemo(() => lib.books.filter((b) => !b.gone), [lib.books])
  // By when they were written, once that is known of most of them.
  const [chosen, setOrder] = useState<Order | null>(null)
  const order = chosen ?? (books.filter(periodFor).length * 2 >= books.length ? 'written' : 'author')
  const pace = useMemo(() => paceOf(lib.books), [lib.books])
  const stretches = useMemo(() => stand(books, order), [books, order])
  const counts = useMemo(() => countUp(books), [books])
  if (!lib.books.length) return <Start />
  const now = books.filter((b) => statusOf(b) === 'reading').sort((a, b) => lastTouched(b).localeCompare(lastTouched(a)))
  const [front, ...others] = now
  const [read, unread] = [books.filter((b) => statusOf(b) === 'finished').length, books.filter((b) => statusOf(b) === 'unread').length]
  const news = lib.past.find((r) => r.news.length)
  const passage = passageOf(lib.notes.filter((n) => n.book !== front?.id), today)
  const when = lib.elsewhere && lib.elsewhere.at > (lib.reading?.at ?? '') ? lib.elsewhere.at : lib.reading?.at
  const thisYear = lib.books.filter((b) => b.finished?.startsWith(today.slice(0, 4))).length
  return (
    <>
      <div className={styles.bar}>
        {(!phone || showing === 'demo') && <ReadButton />}
        {when && <p>{lib.reading && lib.reading.at === when ? lib.reading.device : 'Your Kobo'} was last read {dayWords(dayOf(new Date(when)), today)}{!online && ', and you’re offline'}. <a href="#/history">History</a></p>}
      </div>
      {front ? <OpenBook book={front} notes={lib.notes.filter((n) => n.book === front.id)} open={open} pace={pace} /> : (
        <div className={styles.nothing}><h1>Nothing is open just now</h1><p>{unread ? `${plural(unread, 'book')} on the Kobo ${unread === 1 ? 'is' : 'are'} waiting.` : 'You’ve read everything on it.'} <a href="#/next">What to read next</a></p></div>
      )}
      <BackupReminder app="marginalia" source={source} worth={showing === 'mine' && lib.books.length > 0 && sync.state === 'off'} what="your books, your notes and what you said of them" />
      <div className={styles.columns}>
        {news && <Section title={news === lib.past[0] && dayOf(new Date(news.at)) === today ? 'Since last time' : 'What changed'} side={<span className={styles.quiet}>{dayWords(dayOf(new Date(news.at)), today)}</span>}><NewsList news={news.news.slice(0, 12)} books={lib.books} open={open} />{news.news.length > 12 && <a href="#/history" className={styles.go}>All of it</a>}</Section>}
        {others.length > 0 && <Section title="Also open"><div className={styles.also}>{others.slice(0, 6).map((b) => <BookCard key={b.id} book={b} open={open} extra={`${b.percent}%, ${dayWords(lastTouched(b), today)}`} />)}</div>{others.length > 6 && <button type="button" className={styles.link} onClick={() => browse({ status: 'reading' })}>All {others.length}</button>}</Section>}
      </div>
      <Section className={styles.wideSection} title={plural(books.length, 'book')} side={<label className={styles.order}><span>By</span><select value={order} onChange={(e) => setOrder(e.target.value as Order)} aria-label="Order of the shelf">{Object.entries(ORDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}>
        <p className={styles.quiet}>You’ve read {read}, the ones with a creased spine. {unread} {unread === 1 ? 'hasn’t' : 'haven’t'} been opened.{thisYear > 0 && ` ${thisYear} finished this year.`}</p>
        <Shelf stretches={stretches} open={open} />
      </Section>
      <Section title="What you have">
        <div className={styles.have}>
          <Tallies name="Type" of={counts.types} pick={(type) => browse({ type })} rest={counts.unsorted ? <button type="button" className={styles.link} onClick={() => browse({ only: 'unsorted' })}>{counts.unsorted} not sorted yet</button> : null} />
          <Tallies name="Genre" of={counts.genres.slice(0, 10)} pick={(genre) => browse({ genre })} />
          <Tallies name="Written" of={counts.periods} pick={(period) => browse({ period })} rest={counts.undated ? <button type="button" className={styles.link} onClick={() => browse({ only: 'undated' })}>{counts.undated} with no sure date</button> : null} />
        </div>
      </Section>
      <Catalogue />
      {passage && <Section title="You once marked"><div className={styles.again}><Passage note={passage} book={lib.books.find((b) => b.id === passage.book)} open={open} quiet /></div></Section>}
      {showing === 'mine' && !connected(settings) && lib.notes.length > 0 && <p className={styles.quiet}>This is only on this device. <a href="#/settings">Connect Notion</a> to have it on your phone as well.</p>}
    </>
  )
}
/** How many of each, as a bar whose dark part is what you have read. */
function Tallies<T extends string>({ name, of, pick, rest }: { name: string; of: Tally<T>[]; pick: (x: T) => void; rest?: React.ReactNode }) {
  const most = Math.max(1, ...of.map((t) => t.n))
  return (
    <div>
      <h3>{name}</h3>
      <ul className={styles.tallies}>
        {of.map((t) => <li key={t.name}><button type="button" onClick={() => pick(t.name)} aria-label={`${t.name}: ${t.n}, ${t.read} read`}><span>{t.name}</span><i style={{ width: `${(t.n / most) * 100}%` }}><i style={{ width: `${(t.read / t.n) * 100}%` }} /></i><b>{t.n}</b></button></li>)}
      </ul>
      {rest}
    </div>
  )
}
/** Books Open Library hasn't been asked about: what it would add, and what it is told. */
function Catalogue() {
  const { lib, lookUp, looking, stopLooking, showing } = useLibrary()
  const ask = lib.books.filter((b) => !b.gone && !b.asked && b.author)
  if (looking) return <p className={styles.notice} role="status">Asking Open Library: {looking.done} of {looking.total}. <em>{looking.name}</em> <button type="button" className={styles.link} onClick={stopLooking}>Stop</button></p>
  if (showing === 'demo' || !ask.length) return null
  return <p className={styles.notice}><button type="button" className={styles.small} onClick={() => void lookUp(ask)}>Look up {plural(ask.length, 'book')}</button> Open Library knows when a book was first published and what it is filed under. It’s sent the title, the author and the ISBN, nothing else.</p>
}

function Start() {
  const { show, readIt, showing, sync, settings } = useLibrary()
  const phone = usePhone()
  const on = connected(settings)
  return (
    <div className={styles.start}>
      <h1>Your Kobo knows what you read. This is where you can see it.</h1>
      {phone ? (
        <p>A phone can’t read a Kobo, so do that on a computer. {on ? (sync.state === 'busy' ? 'Fetching your books from Notion…' : 'Once the computer has read it, your books are here too.') : <>Then <a href="#/settings">connect Notion</a> here, and your books come along.</>}</p>
      ) : (
        <>
          <ol>
            <li>Connect the Kobo with its cable, and tap <b>Connect</b> on its screen.</li>
            <li>Press the button below and choose the Kobo’s drive, usually called <b>KOBOeReader</b>.</li>
            <li>That’s it. The browser remembers it: next time it’s read by itself.</li>
          </ol>
          <div className={styles.actions}><ReadButton />{showing === 'mine' && <button type="button" className={styles.plain} onClick={() => show('demo')}>Look at an example first</button>}</div>
          <p className={styles.quiet}>It only reads. Nothing on the Kobo is changed, and no book leaves this computer.</p>
          {!canRemember() && <p className={styles.quiet}>This browser can’t remember a drive, so you’ll choose it each time; Chrome and Edge can. If the hidden <code>.kobo</code> folder is left out, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>.</p>}
        </>
      )}
    </div>
  )
}
