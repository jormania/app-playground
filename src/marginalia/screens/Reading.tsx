import { useMemo } from 'react'
import { BackupReminder } from '../../shared/BackupReminder'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { dayWords, plural } from '../../shared/words'
import { usePhone } from '../../shared/usePhone'
import { useLibrary } from '../app/state'
import { BookCard } from '../components/BookCard'
import { NewsList, ReadButton, Section } from '../components/bits'
import { LookUp } from '../components/LookUp'
import { OpenBook } from '../components/OpenBook'
import { Passage } from '../components/Passage'
import { doneBy, rateOf } from '../lib/insights'
import { dayOf } from '../lib/merge'
import { lastTouched, paceOf, passageOf, secsFor, statusOf, underWay, type Filter } from '../lib/shelf'
import { backupSource } from '../store/backup'
import { connected } from '../store/settings'
import styles from '../styles/ui.module.css'

export function Reading({ open, browse }: { open: (id: string) => void; browse: (f: Partial<Filter>) => void }) {
  const { lib, today, showing, sync, store, settings, online } = useLibrary()
  const phone = usePhone()
  const source = useMemo(() => backupSource(store, () => {}), [store])
  const books = useMemo(() => lib.books.filter((b) => !b.gone), [lib.books])
  const pace = useMemo(() => paceOf(lib.books), [lib.books])
  if (!lib.books.length) return <Start />
  const now = underWay(books)
  const [front, ...others] = now
  const [rate, togo] = [rateOf(lib, today), front && secsFor(front, pace.wpm, true)]
  const ends = rate && togo ? doneBy(togo, rate, today) : undefined
  const by = ends && new Date(`${ends}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  const unread = books.filter((b) => statusOf(b) === 'unread').length
  const news = lib.past.find((r) => r.news.length)
  const passage = passageOf(lib.notes.filter((n) => n.book !== front?.id), today)
  const when = lib.elsewhere && lib.elsewhere.at > (lib.reading?.at ?? '') ? lib.elsewhere.at : lib.reading?.at
  return (
    <>
      <div className={styles.bar}>
        {(!phone || showing === 'demo') && <ReadButton />}
        {when && <p>Updated from your {lib.reading && lib.reading.at === when ? lib.reading.device : 'Kobo'} {dayWords(dayOf(new Date(when)), today)}.{!online && ' You’re offline.'}</p>}
      </div>
      {front ? <OpenBook book={front} notes={lib.notes.filter((n) => n.book === front.id)} open={open} pace={pace} by={by} /> : (
        <div className={styles.nothing}><h1>You’re between books</h1><p>{unread ? `${plural(unread, 'book')} on your Kobo ${unread === 1 ? 'is' : 'are'} waiting for you.` : 'You’ve read everything on your Kobo.'} <a href="#/next">Find your next book</a></p></div>
      )}
      <BackupReminder app="marginalia" source={source} worth={showing === 'mine' && lib.books.length > 0 && sync.state === 'off'} what="your books, your notes and what you thought of them" />
      <div className={styles.columns}>
        {news && <Section title={news === lib.past[0] && dayOf(new Date(news.at)) === today ? 'Since last time' : 'What changed'} side={<span className={styles.quiet}>{dayWords(dayOf(new Date(news.at)), today)}</span>}><NewsList news={news.news} books={lib.books} open={open} first={3} /></Section>}
        {others.length > 0 && <Section title="You’re also reading"><div className={styles.also}>{others.slice(0, 3).map((b) => <BookCard key={b.id} book={b} open={open} extra={`${b.percent}%, ${dayWords(lastTouched(b), today)}`} />)}</div>{others.length > 3 && <button type="button" className={styles.link} onClick={() => browse({ status: 'reading' })}>See all {others.length + 1} you’ve started</button>}</Section>}
      </div>
      <LookUp only="progress" />
      {passage && <Section title="A passage you marked"><div className={styles.again}><Passage note={passage} book={lib.books.find((b) => b.id === passage.book)} open={open} quiet /><p><a href="#/again" className={styles.go}>Revisit more old passages</a></p></div></Section>}
      {showing === 'mine' && !connected(settings) && lib.notes.length > 0 && <p className={styles.quiet}>Your library is only on this device. <a href="#/settings">Connect Notion</a> to see it on your phone too.</p>}
    </>
  )
}
function Start() {
  const { show, readIt, showing, sync, settings } = useLibrary()
  const phone = usePhone()
  const on = connected(settings)
  return (
    <div className={styles.start}>
      <h1>See what your Kobo knows about your reading.</h1>
      {phone ? (
        <p>Phones can’t read a Kobo, so start on a computer. {on ? (sync.state === 'busy' ? 'Getting your books from Notion…' : 'Once you’ve connected the Kobo there, your books show up here too.') : <>Then <a href="#/settings">connect Notion</a> here, and your books will follow.</>}</p>
      ) : (
        <>
          <ol>
            <li>Plug the Kobo in and tap <b>Connect</b> on its screen.</li>
            <li>Press the button below and choose the Kobo’s drive, usually called <b>KOBOeReader</b>.</li>
            <li>That’s it. The browser remembers the drive, so next time the app reads it by itself.</li>
          </ol>
          <div className={styles.actions}><ReadButton />{showing === 'mine' && <button type="button" className={styles.plain} onClick={() => show('demo')}>Look at an example first</button>}</div>
          <p className={styles.quiet}>The app only reads. It changes nothing on the Kobo, and your books never leave this computer.</p>
          {!canRemember() && <p className={styles.quiet}>This browser can’t remember the drive, so you’ll choose it each time. Chrome and Edge can. If the browser leaves out the hidden <code>.kobo</code> folder, <FolderButton files className={styles.link} onFiles={(f) => void readIt(f)}>choose KoboReader.sqlite itself</FolderButton>.</p>}
        </>
      )}
    </div>
  )
}
