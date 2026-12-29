import { useState, type ReactNode } from 'react'
import { ArrowLeft, FolderOpen } from 'lucide-react'
import { canRemember } from '../../shared/drive'
import { FolderButton } from '../../shared/FolderButton'
import { usePhone } from '../../shared/usePhone'
import { dayWords, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { Section } from '../components/bits'
import { InCalibre } from '../components/InCalibre'
import { dayOf } from '../lib/merge'
import styles from '../styles/ui.module.css'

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
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>Calibre</h1>
      <Library />
      {shelf && !lib.books.length && <p className={styles.notice}>Once the Kobo has been read too, this is where you see what isn’t on both.</p>}
      {shelf && apart && lib.books.length > 0 && (
        <>
          <Section title="In Calibre, not on the Kobo">
            <p className={styles.quiet}>{apart.only.length ? `${plural(apart.only.length, 'book')}, the newest first. They’re only listed here: the app never counts them or suggests one.` : 'Everything in Calibre is on the Kobo too.'}</p>
            <Some of={apart.only} row={({ c, left }) => (
              <li key={c.id}>
                <div><b>{c.title}</b>{c.author && <span>{c.author}{c.series && `, ${c.series}${c.seriesNo !== undefined ? ` ${c.seriesNo}` : ''}`}</span>}<small>{left ? `Was on the Kobo until ${dayWords(left, today)}` : c.added && `Put in Calibre ${dayWords(c.added, today)}`}</small></div>
                <InCalibre book={c} className={styles.link}>Open in Calibre</InCalibre>
              </li>
            )} />
          </Section>
          {apart.alone.length > 0 && <Section title="Only on the Kobo">
            <p className={styles.quiet}>{plural(apart.alone.length, 'book')} you put on the Kobo {apart.alone.length === 1 ? 'isn’t' : 'aren’t'} in Calibre. If the Kobo broke, {apart.alone.length === 1 ? 'it' : 'they'} would be lost with it.</p>
            <Some of={apart.alone} row={(b) => <li key={b.id}><div><b><button type="button" className={styles.bookLink} onClick={() => open(b.id)}>{b.title}</button></b>{b.author && <span>{b.author}</span>}<small>Put on {dayWords(b.added, today)}</small></div></li>} />
          </Section>}
        </>
      )}
    </>
  )
}
function Some<T>({ of, row }: { of: T[]; row: (x: T) => ReactNode }) {
  const [most, setMost] = useState(SOME)
  return <>{of.length > 0 && <ul className={styles.wants}>{of.slice(0, most).map(row)}</ul>}{of.length > most && <button type="button" className={styles.plain} onClick={() => setMost(most + 100)}>Show more ({of.length - most} left)</button>}</>
}

/** Where the library is, and how to say so. */
function Library() {
  const { calibre, showing, today, ask } = useLibrary()
  const phone = usePhone()
  const { state, shelf } = calibre
  const read = shelf && `${shelf.name || 'The library'} has ${plural(shelf.books.length, 'book')}. It was last read ${dayWords(dayOf(new Date(shelf.at)), today)}.`
  if (showing === 'demo') return <p className={styles.lead}>The example reader keeps {plural(shelf?.books.length ?? 0, 'book')} in Calibre. Choose your own library once you use your own books.</p>
  if (phone) return <p className={styles.lead}>This works on the computer that has Calibre. A phone can’t read its library.</p>
  const choose = (words: string, main: boolean) => <FolderButton files className={main ? styles.main : styles.link} onFiles={(f) => void calibre.choose(f)} onPick={canRemember() ? () => void calibre.choose() : undefined}>{main && <FolderOpen size={18} aria-hidden />} {words}</FolderButton>
  if (!shelf) return (
    <>
      <p className={styles.lead}>Let the app read your Calibre library, and your own tags, series and dates count for the books on your Kobo. When you change them in Calibre, they change here.</p>
      <p className={styles.quiet} style={{ marginTop: 14 }}>{canRemember() ? <>Choose the folder with <code>metadata.db</code> in it, usually called <b>Calibre Library</b>.</> : <>Choose the file <code>metadata.db</code> in your library’s folder, usually called <b>Calibre Library</b>. This browser can’t remember it, so you’ll choose it again when something has changed; Chrome and Edge can.</>} It only reads. Nothing in Calibre is changed, and nothing leaves this computer.</p>
      <div className={styles.actions}>{choose(canRemember() ? 'Choose the library' : 'Choose metadata.db', true)}{state === 'unsure' && <button type="button" className={styles.plain} onClick={() => void calibre.ask()}>Allow the one you chose</button>}</div>
    </>
  )
  return (
    <>
      <p className={styles.lead}>{read}</p>
      {state === 'unsure' ? <p className={styles.notice}><button type="button" className={styles.small} onClick={() => void calibre.ask()}>Let it look again</button> The browser wants your permission before it reads the folder. “Allow on every visit” saves you the question.</p>
        : <p className={styles.quiet} style={{ marginTop: 10 }}>{state === 'here' ? 'While the app is open, a change in Calibre is read by itself.' : state === 'away' ? 'Its folder isn’t there just now, so this is how it was then.' : ''} {choose(canRemember() ? 'Choose another folder' : 'Read it again', false)} <button type="button" className={styles.link} onClick={async () => { if (await ask({ title: 'Stop reading Calibre?', message: 'The tags and series it gave your books stay as they are. Nothing in Calibre is touched.', yes: 'Stop' })) await calibre.forget() }}>Stop reading it</button></p>}
    </>
  )
}
