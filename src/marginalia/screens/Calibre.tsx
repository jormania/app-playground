import { Back } from '../../collection/bits'
import { useState, type ReactNode } from 'react'
import { FolderOpen, Tablet } from 'lucide-react'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { usePhone } from '../../shared/usePhone'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { Section } from '../components/bits'
import { InCalibre } from '../components/InCalibre'
import { newThere } from '../lib/calibre'
import { dayOf } from '../lib/merge'
import styles from '../styles'

/** How many of a list are drawn before you ask for more. */
const SOME = 30

/**
 * Calibre's library beside the Kobo. What is only in Calibre isn't waiting to be read: it is a leftover or somebody
 * else's (lib/calibre.ts), so it is listed here, plainly, and nowhere else.
 */
export function Calibre({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, calibre, apart, today } = useLibrary()
  const { shelf } = calibre
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>Calibre</h1>
      <Library />
      {shelf && !lib.books.length && <p className={styles.notice}>Read your Kobo too, and you’ll see here which books are only in one place.</p>}
      {shelf && apart && lib.books.length > 0 && (
        <>
          <Section title="In Calibre, not on the Kobo" icon={FolderOpen} id="only-there">
            <p className={styles.quiet}>{apart.only.length ? `${plural(apart.only.length, 'book')}, newest first. They’re only listed here: the app doesn’t count or suggest them.` : 'Everything in Calibre is also on the Kobo.'}</p>
            <Some of={apart.only} least={newThere(apart, today).length} row={({ c, left }) => (
              <li key={c.id}>
                <div><b>{c.title}</b>{c.author && <span>{c.author}{c.series && `, ${c.series}${c.seriesNo !== undefined ? ` ${c.seriesNo}` : ''}`}</span>}<small>{left ? `Was on the Kobo until ${dayWords(left, today)}` : c.added && `Added to Calibre ${dayWords(c.added, today)}`}</small></div>
                <InCalibre book={c} className={styles.link}>Open in Calibre</InCalibre>
              </li>
            )} />
          </Section>
          {apart.alone.length > 0 && <Section title="Only on the Kobo" icon={Tablet}>
            <p className={styles.quiet}>{apart.alone.length === 1 ? 'This book has no copy in Calibre, so you’d lose it if the Kobo broke.' : `These ${apart.alone.length} books have no copy in Calibre, so you’d lose them if the Kobo broke.`}</p>
            <Some of={apart.alone} row={(b) => <li key={b.id}><div><b><button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button></b>{b.author && <span>{b.author}</span>}<small>Added {dayWords(b.added, today)}</small></div></li>} />
          </Section>}
        </>
      )}
    </>
  )
}
/** `least`: what has to be in sight at once. Today's "See all" counts the new ones, and they come first. */
function Some<T>({ of, row, least = 0 }: { of: T[]; row: (x: T) => ReactNode; least?: number }) {
  const [most, setMost] = useState(Math.max(SOME, least))
  return <>{of.length > 0 && <ul className={styles.wants}>{of.slice(0, most).map(row)}</ul>}{of.length > most && <button type="button" className={styles.plain} onClick={() => setMost(most + 100)}>Show more ({of.length - most} left)</button>}</>
}

/** Where the library is, and how to say so. */
function Library() {
  const { calibre, showing, today, ask } = useLibrary()
  const phone = usePhone()
  const { state, shelf } = calibre
  const read = shelf && `${shelf.name || 'Your library'} has ${plural(shelf.books.length, 'book')}. Last checked ${dayWords(dayOf(new Date(shelf.at)), today)}.`
  if (showing === 'demo') return <p className={styles.lead}>The demo has {plural(shelf?.books.length ?? 0, 'book')} in Calibre. You can connect your own library once you switch to your own books.</p>
  if (phone) return <p className={styles.lead}>Connect Calibre on the computer where you use it. A phone can’t read its library.</p>
  const choose = (words: string, main: boolean) => <FolderButton files className={main ? styles.main : styles.link} onFiles={(f) => void calibre.choose(f)} onPick={canRemember() ? () => void calibre.choose() : undefined}>{main && <FolderOpen size={18} aria-hidden />} {words}</FolderButton>
  if (!shelf) return (
    <>
      <p className={styles.lead}>Connect your Calibre library, and the books on your Kobo get your own tags, series and dates. Change them in Calibre, and they change here too.</p>
      <p className={styles.quiet} style={{ marginTop: 14 }}>{canRemember() ? <>Choose the folder with <code>metadata.db</code> in it, usually called <b>Calibre Library</b>.</> : <>Choose the file <code>metadata.db</code> in your library’s folder, usually called <b>Calibre Library</b>. This browser can’t remember the file, so you’ll choose it again after a change. Chrome and Edge can.</>} The app only reads it. Nothing in Calibre changes, and nothing leaves this computer.</p>
      <div className={styles.actions}>{choose(canRemember() ? 'Choose the library' : 'Choose metadata.db', true)}{state === 'unsure' && <button type="button" className={styles.plain} onClick={() => void calibre.ask()}>Allow access again</button>}</div>
    </>
  )
  return (
    <>
      <p className={styles.lead}>{read}</p>
      {state === 'unsure' ? <div className={styles.offer}><button type="button" className={styles.small} onClick={() => void calibre.ask()}>Allow access</button><p>The browser needs your OK before the app can read the folder. Choose “Allow on every visit” so it stops asking.</p></div>
        : <p className={styles.quiet} style={{ marginTop: 10 }}>{state === 'here' ? 'While the app is open, changes you make in Calibre show up here.' : state === 'away' ? 'The folder isn’t available right now, so this is from last time.' : ''} {choose(canRemember() ? 'Choose another folder' : 'Read it again', false)} <button type="button" className={styles.link} onClick={async () => { if (await ask({ title: 'Disconnect Calibre?', message: 'The tags and series already here stay. Nothing in Calibre changes.', yes: 'Disconnect' })) await calibre.forget() }}>Disconnect</button></p>}
    </>
  )
}
