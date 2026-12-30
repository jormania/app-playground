import { Back } from '../../collection/bits'
import { useMemo, useState } from 'react'
import { BookX, Check, Copy, FileType, ImageOff, ListOrdered, Shapes, UserX, type LucideIcon } from 'lucide-react'
import { plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { FirstFew, Section } from '../components/bits'
import { Cover } from '../components/Cover'
import { InCalibre } from '../components/InCalibre'
import { LookUp } from '../components/LookUp'
import { howMany, needsALook, TROUBLE, type Trouble } from '../lib/care'
import styles from '../styles'

const SIGN: Record<Trouble, LucideIcon> = { file: BookX, cover: ImageOff, title: FileType, author: UserX, series: ListOrdered, twice: Copy, sort: Shapes }

/** What is wrong with the copies on the Kobo, and where to put each right. Nothing is repaired from here. */
export function Care({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, showing, fine, calibre } = useLibrary()
  const found = useMemo(() => needsALook(lib, showing === 'mine'), [lib, showing])
  const silent = lib.books.filter((b) => !b.gone).flatMap((book) => (book.fine ?? []).flatMap((t) => (t in TROUBLE ? [{ book, trouble: t as keyof typeof TROUBLE }] : [])))
  const [shown, setShown] = useState(false)
  const n = howMany(found)
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>What needs a look</h1>
      <p className={styles.lead}>{n ? `${plural(n, 'book')} on your Kobo could use a fix, usually a quick one in Calibre. A book drops off this list once the app ${calibre.shelf ? 'sees the change' : 'reads the Kobo again'}.` : 'All good. Every book on your Kobo has what it needs.'}</p>
      {found.map(({ trouble, books }) => (
        <Section key={trouble} title={TROUBLE[trouble].name} icon={SIGN[trouble]} count={books.length}>
          <p className={styles.quiet}>{TROUBLE[trouble].what}</p>
          {trouble === 'sort' && <LookUp />}
          <FirstFew of={books} first={5}>{(some) => <ul className={styles.careList}>
            {some.map(({ book: b, why }) => (
              <li key={b.id}>
                <button type="button" className={styles.careBook} data-book={b.id} onClick={() => open(b.id)}><Cover book={b} /><span><b>{b.title}</b>{b.author && <span>{b.author}</span>}{why && <small>{why}</small>}</span></button>
                <span className={styles.careTools}><InCalibre book={b} className={styles.link} /><button type="button" className={styles.small} aria-label={`${b.title} is fine as it is`} onClick={() => fine(b, trouble, true)}><Check size={15} aria-hidden /> It’s fine</button></span>
              </li>
            ))}
          </ul>}</FirstFew>
        </Section>
      ))}
      {silent.length > 0 && (
        <div className={styles.notice}>
          <button type="button" className={styles.link} aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'} the {silent.length} you said {silent.length === 1 ? 'is' : 'are'} fine</button>
          {shown && <ul className={styles.wants}>{silent.map(({ book: b, trouble }) => <li key={b.id + trouble}><div><b>{b.title}</b><small>{TROUBLE[trouble].name}</small></div><button type="button" className={styles.link} aria-label={`List ${b.title} again`} onClick={() => fine(b, trouble, false)}>List it again</button></li>)}</ul>}
        </div>
      )}
    </>
  )
}
