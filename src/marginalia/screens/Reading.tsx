import { useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, BookmarkCheck, BookOpen, ClipboardCopy, Library, Quote, Shuffle, Sparkles, Tablet, TriangleAlert } from 'lucide-react'
import { SearchFor } from '../../collection/bits'
import { Start as First } from '../../collection/Start'
import { BackupReminder } from '../../shared/BackupReminder'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { dayWords, hours, onDay, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { AskRating } from '../components/AskRating'
import { ReadButton, Section } from '../components/bits'
import { Bookshelf } from '../components/Bookshelf'
import { Cover } from '../components/Cover'
import { EmptyShelf } from '../components/EmptyShelf'
import { JustOut, useJustOut } from '../components/JustOut'
import { LookUp } from '../components/LookUp'
import { OpenBook } from '../components/OpenBook'
import { Passage } from '../components/Passage'
import { ReadingGoal } from '../components/ReadingGoal'
import { WhatsNew } from '../components/WhatsNew'
import type { Book } from '../domain'
import { another } from '../lib/again'
import { findings, howMany } from '../lib/checks'
import { jobsIn } from '../lib/fixes'
import { doneBy, rateOf } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { upNext } from '../lib/next'
import { latest, spanWords } from '../lib/recap'
import { paceOf, roundTime, secsFor, statusOf, underWay, type Filter } from '../lib/shelf'
import { backupSource } from '../store/backup'
import { connected } from '../store/settings'
import styles from '../styles'

/**
 * The front page, put together as Liner Notes' is: what you have to flick through, a sentence that says how things stand, the
 * search, and then one matter after another. Each answers one question: what happened since last time, where am I, what
 * did I mark, and is this up to date.
 */
export function Reading({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, showing, sync, store, settings, online, there, reading } = useLibrary()
  const phone = usePhone()
  const source = useMemo(() => backupSource(store, () => {}), [store])
  const books = useMemo(() => lib.books.filter((b) => !b.gone), [lib.books])
  const pace = useMemo(() => paceOf(lib.books), [lib.books])
  const now = useMemo(() => underWay(books), [books])
  const marked = useMemo(() => new Set(lib.notes.filter((n) => !n.gone).map((n) => n.book)), [lib.notes])
  const [picked, setPicked] = useState('')
  const [show, setShow] = useState<{ id: string }>()
  const [turn, setTurn] = useState(0)
  // Open at the one you picked, here or on the shelf, or else at the one you opened last. The rest of the shelf doesn't change it.
  const at = now.find((b) => b.id === picked) ?? now[0]
  const seen = (id: string) => { if (now.some((b) => b.id === id)) setPicked(id) }
  const out = useJustOut()
  const passages = useMemo(() => lib.notes.filter((n) => n.book !== at?.id), [lib.notes, at?.id])
  if (!lib.books.length) return <Start />

  const [rate, togo] = [rateOf(lib, today), at && secsFor(at, pace.wpm, true)]
  const ends = rate && togo ? doneBy(togo, rate, today) : undefined
  const by = ends && new Date(`${ends}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  const unread = books.filter((b) => statusOf(b) === 'unread').length
  const nearest = now.map((b) => ({ b, secs: secsFor(b, pace.wpm, true) })).filter((x) => x.secs !== undefined).sort((a, b) => a.secs! - b.secs!)[0]
  const news = latest(lib)
  const next = upNext(lib, today)
  const wrong = howMany(findings(lib, showing === 'mine', false))
  const [refused, ready] = [jobsIn(lib, 'refused').length, jobsIn(lib, 'ready').length]
  const [passage, more] = [another(passages, today, turn), another(passages, today, turn + 1)]
  const when = lib.elsewhere && lib.elsewhere.at > (lib.reading?.at ?? '') ? lib.elsewhere.at : lib.reading?.at
  /** Everything here is as old as the last reading. After two weeks that is worth a word. */
  const old = showing === 'mine' && when && (Date.parse(today) - Date.parse(dayOf(new Date(when)))) / 86_400_000 >= OLD ? `The Kobo was last read ${onDay(dayWords(dayOf(new Date(when)), today))}. Connect it${phone ? ' to your computer' : ''} to bring this up to date.` : ''
  const search = <SearchFor words="A book, an author, a subject" search={(query) => browse({ query })} />
  return (
    <>
      {phone && <div className={styles.first}>{search}</div>}
      {books.length > 0 && <Bookshelf books={books} marked={marked} wpm={pace.wpm} today={today} open={open} seen={seen} show={show} />}
      <section className={styles.hero}>
        {now.length ? <>
          <h1>You’re reading {now.length === 1 ? 'one book.' : <button type="button" onClick={() => browse({ status: 'reading' })}>{now.length} books.</button>}</h1>
          {nearest && <p>{now.length > 1 ? `${nearest.b.title} is the closest to its end, with about` : 'About'} {hours(roundTime(nearest.secs!)).replace(/ /g, '\u00a0')} to go.</p>}
        </> : <>
          <h1>You’re between books. <a href="#/next/kobo">Find the next one.</a></h1>
          <p>{unread ? `${plural(unread, 'book')} on your Kobo ${unread === 1 ? 'is' : 'are'} waiting for you.` : 'You’ve read everything on your Kobo.'}</p>
        </>}
        {!phone && search}
      </section>
      <BackupReminder app="marginalia" source={source} worth={showing === 'mine' && lib.books.length > 0 && sync.state === 'off'} what="your books, your notes and what you thought of them" />
      <LookUp only="progress" />

      <div className={styles.bands}>
        {(news || out || lib.past.length > 0) && (
          <Section title="What’s new" icon={Sparkles}>
            {news ? <>
              <p className={styles.lead}>{news.quiet && `Nothing new when the Kobo was read ${onDay(dayWords(dayOf(new Date(news.quiet)), today))}. This is from the time before. `}{spanWords(news.recap, today, !!news.quiet)}</p>
              <WhatsNew of={news.recap} open={open} />
              {lib.past.length > 1 && <p className={styles.after}><a className={styles.go} href="#/history">Earlier updates <ArrowRight size={16} aria-hidden /></a></p>}
            </> : <p className={styles.quiet}>From the next time the Kobo is read, you’ll see here what you’ve read, finished and marked since.</p>}
            {old && <p className={styles.notice}>{old}</p>}
            {out && <JustOut of={out} open={open} />}
          </Section>
        )}
        <ReadingGoal />
        <AskRating open={open} />
        {at && <Section title="Where you are" icon={BookOpen}>{now.length > 1 && <Among books={now} at={at.id} today={today} pick={(id) => { setPicked(id); setShow({ id }) }} />}<OpenBook key={at.id} book={at} today={today} notes={lib.notes.filter((n) => n.book === at.id)} open={open} pace={pace} by={by} alone={now.length === 1} /></Section>}
        {next.length > 0 && (
          <Section title="Up next" icon={BookmarkCheck}>
            <ul className={styles.came} data-center="">{next.slice(0, 6).map(({ book: b, why }) => <li key={b.id}><button type="button" data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span>{b.title}</span></button><small>{why}</small></li>)}</ul>
            <p className={styles.after}><a className={styles.go} href="#/next/kobo">See what else could be next <ArrowRight size={16} aria-hidden /></a></p>
          </Section>
        )}
        {passage && (
          <Section title="Something you marked" icon={Quote}>
            <div className={styles.said} aria-live="polite"><Passage key={passage.id} note={passage} book={lib.books.find((b) => b.id === passage.book)} open={open} quiet /></div>
            <div className={styles.actions}>{more && more.id !== passage.id && <button type="button" className={styles.small} onClick={() => setTurn(turn + 1)}><Shuffle size={16} aria-hidden /> Show another</button>}<a className={styles.go} href="#/notes">All your notes <ArrowRight size={16} aria-hidden /></a></div>
          </Section>
        )}
        {wrong > 0 && (
          <Section title="Needs a look" icon={TriangleAlert} tone="needs">
            <p className={styles.quiet}>{wrong === 1 ? '1 book has' : `${wrong} books have`} something missing or wrong.</p>
            <p><a className={styles.go} href="#/todo">Put {wrong === 1 ? 'it' : 'them'} right <ArrowRight size={16} aria-hidden /></a></p>
          </Section>
        )}
        {refused + ready > 0 && (
          <Section title="For the skill" icon={ClipboardCopy} count={refused + ready}>
            <p className={styles.quiet}>{[ready && `${plural(ready, 'job')} ${ready === 1 ? 'is' : 'are'} ready to hand over.`, refused && `${plural(refused, 'job')} couldn’t be done, and ${refused === 1 ? 'waits' : 'wait'} for your word.`].filter(Boolean).join(' ')}</p>
            <p><a className={styles.go} href="#/todo">Your to-do list <ArrowRight size={16} aria-hidden /></a></p>
          </Section>
        )}
        <Section title="The Kobo" icon={Tablet}>
          <p className={styles.quiet}>{when ? `Updated ${dayWords(dayOf(new Date(when)), today)} from your ${lib.reading?.at === when ? lib.reading.device : 'Kobo'}.` : 'Not read yet.'}{!online && ' You’re offline.'} {showing === 'mine' && (connected(settings) ? sync.state === 'idle' && 'It’s all saved in Notion.' : <>Your library is only on this device. <a href="#/settings">Connect Notion</a> to see it on your phone too.</>)}</p>
          {phone && showing === 'mine' ? <p className={styles.quiet}>It’s read on your computer. What’s new there shows up here.</p> : <div className={styles.actions}><ReadButton main={!phone} /></div>}
          {there === 'away' && !reading && !phone && <p className={styles.quiet}>It isn’t plugged in right now.</p>}
        </Section>
      </div>
    </>
  )
}
/** After how many days without the Kobo that is said. */
const OLD = 14
/** How many stand in a line, so that several lines are as good as even: five are three and two, never four and one. */
const inOneLine = (all: number, most: number) => Math.ceil(all / Math.ceil(all / most))
/** Every book you are in the middle of, one press from the other. */
function Among({ books, at, today, pick }: { books: Book[]; at: string; today: string; pick: (id: string) => void }) {
  return (
    <div className={styles.among} style={{ '--n': inOneLine(books.length, 7), '--on-phone': inOneLine(books.length, 4) } as CSSProperties} role="group" aria-label="The books you’re reading">
      {books.map((b) => (
        <button key={b.id} type="button" aria-current={b.id === at || undefined} aria-label={`${b.title}, ${b.percent}% in`} onClick={() => pick(b.id)}>
          <Cover book={b} />
          <b>{b.percent}%</b>
          {b.lastRead && <small>{dayWords(b.lastRead, today)}</small>}
        </button>
      ))}
    </div>
  )
}
function Start() {
  const { show, readIt, showing, sync, syncNow, settings, online } = useLibrary()
  const demo = showing === 'mine' && <button type="button" className={styles.plain} onClick={() => show('demo')}><Library size={18} aria-hidden /> Look at the demo first</button>
  return (
    <First phone={usePhone()} linked={connected(settings)} online={online} sync={sync} retry={() => void syncNow()} demo={demo} art={<EmptyShelf />} words={{ app: 'Marginalia', things: 'books', device: 'Kobo', same: 'books and notes' }}>
      <h1>See what your Kobo knows about your reading.</h1>
      <ol>
        <li>Plug the Kobo in and tap <b>Connect</b> on its screen.</li>
        <li>Press the button below and choose the Kobo’s drive, usually called <b>KOBOeReader</b>.</li>
        <li>That’s it. The browser remembers the drive, so next time the app reads it by itself.</li>
      </ol>
      <div className={styles.actions}><ReadButton />{demo}</div>
      <p className={styles.quiet}>The app only reads. It changes nothing on the Kobo, and your books never leave this computer.</p>
      {!canRemember() && <p className={styles.quiet}>This browser can’t remember the drive, so you’ll choose it each time. Chrome and Edge can. If the browser leaves out the hidden <code>.kobo</code> folder, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>.</p>}
    </First>
  )
}
