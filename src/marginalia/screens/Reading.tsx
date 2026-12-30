import { useMemo, useState } from 'react'
import { BookOpen, Quote, Shuffle, Sparkles, Tablet } from 'lucide-react'
import { SearchFor } from '../../collection/bits'
import { BackupReminder } from '../../shared/BackupReminder'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { dayWords, hours, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { NewsList, ReadButton, Section } from '../components/bits'
import { Bookshelf } from '../components/Bookshelf'
import { EmptyShelf } from '../components/EmptyShelf'
import { LookUp } from '../components/LookUp'
import { OpenBook } from '../components/OpenBook'
import { Passage } from '../components/Passage'
import { another } from '../lib/again'
import { doneBy, rateOf } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { paceOf, roundTime, secsFor, statusOf, underWay, type Filter } from '../lib/shelf'
import { backupSource } from '../store/backup'
import { connected } from '../store/settings'
import styles from '../styles'

/**
 * The front page, put together as Liner Notes' is: what you have to flick through, a sentence that says how things stand, the
 * search, and then one matter after another. Each answers one question: where did I stop, what happened, what did I mark, and
 * is this up to date.
 */
export function Reading({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, showing, sync, store, settings, online, there, reading } = useLibrary()
  const phone = usePhone()
  const source = useMemo(() => backupSource(store, () => {}), [store])
  const books = useMemo(() => lib.books.filter((b) => !b.gone), [lib.books])
  const pace = useMemo(() => paceOf(lib.books), [lib.books])
  const now = useMemo(() => underWay(books), [books])
  const marked = useMemo(() => new Set(lib.notes.filter((n) => !n.gone).map((n) => n.book)), [lib.notes])
  const [ahead, setAhead] = useState('')
  const [turn, setTurn] = useState(0)
  // Open at the book on the shelf in front of you, where you are in the middle of it, or else at the one you read last.
  const at = now.find((b) => b.id === ahead) ?? now[0]
  const passages = useMemo(() => lib.notes.filter((n) => n.book !== at?.id), [lib.notes, at?.id])
  if (!lib.books.length) return <Start />

  const [rate, togo] = [rateOf(lib, today), at && secsFor(at, pace.wpm, true)]
  const ends = rate && togo ? doneBy(togo, rate, today) : undefined
  const by = ends && new Date(`${ends}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  const unread = books.filter((b) => statusOf(b) === 'unread').length
  const nearest = now.map((b) => ({ b, secs: secsFor(b, pace.wpm, true) })).filter((x) => x.secs !== undefined).sort((a, b) => a.secs! - b.secs!)[0]
  const news = lib.past.find((r) => r.news.length)
  const fresh = news === lib.past[0] && news && dayOf(new Date(news.at)) === today
  const [passage, more] = [another(passages, today, turn), another(passages, today, turn + 1)]
  const when = lib.elsewhere && lib.elsewhere.at > (lib.reading?.at ?? '') ? lib.elsewhere.at : lib.reading?.at
  const search = <SearchFor words="A book, an author, a subject" search={(query) => browse({ query })} />
  return (
    <>
      {phone && <div className={styles.first}>{search}</div>}
      {books.length > 0 && <Bookshelf books={books} marked={marked} wpm={pace.wpm} today={today} open={open} seen={setAhead} />}
      <section className={styles.hero}>
        {now.length ? <>
          <h1>You’re reading {now.length === 1 ? 'one book.' : <button type="button" onClick={() => browse({ status: 'reading' })}>{now.length} books.</button>}</h1>
          {nearest && <p>{now.length > 1 ? `${nearest.b.title} is the closest to its end, with about` : 'About'} {hours(roundTime(nearest.secs!)).replace(/ /g, '\u00a0')} to go.</p>}
        </> : <>
          <h1>You’re between books. <a href="#/next">Find the next one.</a></h1>
          <p>{unread ? `${plural(unread, 'book')} on your Kobo ${unread === 1 ? 'is' : 'are'} waiting for you.` : 'You’ve read everything on your Kobo.'}</p>
        </>}
        {!phone && search}
      </section>
      <BackupReminder app="marginalia" source={source} worth={showing === 'mine' && lib.books.length > 0 && sync.state === 'off'} what="your books, your notes and what you thought of them" />
      <LookUp only="progress" />

      <div className={styles.bands}>
        {at && <Section title="Where you stopped" icon={BookOpen}><OpenBook book={at} notes={lib.notes.filter((n) => n.book === at.id)} open={open} pace={pace} by={by} /></Section>}
        {news && <Section title={fresh ? 'Since last time' : 'What changed'} icon={Sparkles}>{!fresh && <p className={styles.quiet}>When the Kobo was read {dayWords(dayOf(new Date(news.at)), today)}.</p>}<NewsList news={news.news} books={lib.books} open={open} first={phone ? 4 : 5} covers /></Section>}
        {passage && (
          <Section title="Something you marked" icon={Quote}>
            <div className={styles.said} aria-live="polite"><Passage key={passage.id} note={passage} book={lib.books.find((b) => b.id === passage.book)} open={open} quiet /></div>
            {more && more.id !== passage.id && <div className={styles.actions}><button type="button" className={styles.small} onClick={() => setTurn(turn + 1)}><Shuffle size={16} aria-hidden /> Show another</button></div>}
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
function Start() {
  const { show, readIt, showing, sync, settings } = useLibrary()
  const phone = usePhone()
  const on = connected(settings)
  const demo = showing === 'mine' && <button type="button" className={styles.plain} onClick={() => show('demo')}>Look at the demo first</button>
  return (
    <section className={styles.start}>
      <EmptyShelf />
      {phone ? <>
        <h1>{on ? (sync.state === 'busy' ? 'Getting your books from Notion…' : 'Nothing in Notion yet.') : 'Your Kobo, on your phone.'}</h1>
        <p>{on ? 'Open Marginalia on the computer and read the Kobo there. What it finds shows up here.' : 'The Kobo is read on your computer. Connect Notion here, and the same books and notes show up on this phone.'}</p>
        <div className={styles.actions}>{!on && <a className={styles.main} href="#/settings">Connect Notion</a>}{demo}</div>
      </> : <>
        <h1>See what your Kobo knows about your reading.</h1>
        <ol>
          <li>Plug the Kobo in and tap <b>Connect</b> on its screen.</li>
          <li>Press the button below and choose the Kobo’s drive, usually called <b>KOBOeReader</b>.</li>
          <li>That’s it. The browser remembers the drive, so next time the app reads it by itself.</li>
        </ol>
        <div className={styles.actions}><ReadButton />{demo}</div>
        <p className={styles.quiet}>The app only reads. It changes nothing on the Kobo, and your books never leave this computer.</p>
        {!canRemember() && <p className={styles.quiet}>This browser can’t remember the drive, so you’ll choose it each time. Chrome and Edge can. If the browser leaves out the hidden <code>.kobo</code> folder, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>.</p>}
      </>}
    </section>
  )
}
