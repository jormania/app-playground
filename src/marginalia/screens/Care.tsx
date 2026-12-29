import { useMemo, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { InCalibre } from '../components/InCalibre'
import { howMany, needsALook, TROUBLE } from '../lib/care'
import styles from '../styles/ui.module.css'

/** What is wrong with the copies on the Kobo, and where to put each right. Nothing is repaired from here. */
export function Care({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, showing, fine, calibre } = useLibrary()
  const found = useMemo(() => needsALook(lib, showing === 'mine'), [lib, showing])
  const silent = lib.books.filter((b) => !b.gone).flatMap((book) => (book.fine ?? []).flatMap((t) => (t in TROUBLE ? [{ book, trouble: t as keyof typeof TROUBLE }] : [])))
  const [shown, setShown] = useState(false)
  const n = howMany(found)
  return (
    <>
      <button type="button" className={styles.back} onClick={back}><ArrowLeft size={18} aria-hidden /> Back</button>
      <h1 className={styles.title}>What needs a look</h1>
      <p className={styles.lead}>{n ? `${plural(n, 'book')} on your Kobo ${n === 1 ? 'has' : 'have'} something to put right in Calibre. Once it’s right, it’s off this list the next time ${calibre.shelf ? 'Calibre or the Kobo is' : 'the Kobo is'} read.` : 'Nothing. Every book on your Kobo has what it needs.'}</p>
      {found.map(({ trouble, books }) => (
        <Section key={trouble} title={TROUBLE[trouble].name} side={<span className={styles.quiet}>{plural(books.length, 'book')}</span>}>
          <p className={styles.quiet}>{TROUBLE[trouble].what}</p>
          <ul className={styles.careList}>
            {books.map(({ book: b, why }) => (
              <li key={b.id}>
                <button type="button" className={styles.careBook} data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}{why && <small>{why}</small>}</span></button>
                <span className={styles.careTools}><InCalibre book={b} className={styles.link} /><button type="button" className={styles.small} aria-label={`${b.title} is fine as it is`} onClick={() => fine(b, trouble, true)}><Check size={15} aria-hidden /> It’s fine</button></span>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      {silent.length > 0 && (
        <div className={styles.notice}>
          <button type="button" className={styles.link} aria-expanded={shown} onClick={() => setShown(!shown)}>{plural(silent.length, 'thing')} you said {silent.length === 1 ? 'is' : 'are'} fine</button>
          {shown && <ul className={styles.wants}>{silent.map(({ book: b, trouble }) => <li key={b.id + trouble}><div><b>{b.title}</b><small>{TROUBLE[trouble].name}</small></div><button type="button" className={styles.link} aria-label={`List ${b.title} again`} onClick={() => fine(b, trouble, false)}>List it again</button></li>)}</ul>}
        </div>
      )}
    </>
  )
}
