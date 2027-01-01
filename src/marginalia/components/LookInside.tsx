import { BookmarkCheck, BookmarkPlus } from 'lucide-react'
import { Modal } from '../../ds'
import type { Book } from '../domain'
import { useLibrary } from '../app/state'
import { openingToShow } from '../lib/openings'
import { knowingOf, worthKnowing, type Worth } from '../lib/choose'
import { Cover } from './Cover'
import styles from '../styles'

/** How a book begins, set as its first page would be. */
export const Beginning = ({ text }: { text: string }) => <div className={styles.beginning}>{text.split('\n').map((p, i) => <p key={i}>{p}</p>)}</div>
export const Knowing = ({ of }: { of: Worth[] }) => <ul className={styles.knowing}>{of.map((x) => <li key={x.of}>{x.words}.</li>)}</ul>

/** A book taken down from the shelf before you decide: how it begins, what it is about, what is worth knowing. */
export function LookInside({ book: b, why, close, open }: { book: Book; why: string[]; close: () => void; open: (id: string) => void }) {
  const { lib, today, say, toast } = useLibrary()
  const begins = openingToShow(b)
  const know = worthKnowing(b, lib, knowingOf(lib, today))
  return (
    <Modal open onClose={close} title={b.title}>
      <div className={styles.inside}>
        <div className={styles.insideHead}><span><Cover book={b} /></span><div><p className={styles.dealBy}>{b.author}</p>{why.length > 0 && <ul>{why.map((x) => <li key={x}>{x}</li>)}</ul>}</div></div>
        {begins && <section><h3>How it begins</h3><Beginning text={begins} /></section>}
        {b.about && <section><h3>What it’s about</h3><div className={styles.about}>{(b.about.length > 900 ? `${b.about.slice(0, 860).replace(/\s+\S*$/, '')} …` : b.about).split('\n').map((l, i) => <p key={i}>{l}</p>)}</div></section>}
        {!begins && !b.about && <p className={styles.quiet}>{b.bytes === undefined ? 'The app hasn’t opened this book yet. It will the next time you read the Kobo on your computer.' : 'The file has no description.'}</p>}
        {know.length > 0 && <section><h3>Good to know</h3><Knowing of={know} /></section>}
        <p className={styles.actions}>
          <button type="button" className={styles.main} onClick={() => { say(b.id, { next: b.mine.next ? undefined : true }); if (!b.mine.next) { toast(`${b.title} is on your pile`); close() } }}>{b.mine.next ? <BookmarkCheck size={18} aria-hidden /> : <BookmarkPlus size={18} aria-hidden />} {b.mine.next ? 'Take off your pile' : 'Add to your pile'}</button>
          <button type="button" className={styles.plain} onClick={() => { close(); open(b.id) }}>Open its page</button>
        </p>
      </div>
    </Modal>
  )
}
