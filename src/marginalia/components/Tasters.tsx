import { useMemo, useState } from 'react'
import { BookmarkCheck, BookmarkPlus, BookOpen, Shuffle, TextQuote } from 'lucide-react'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import type { Book } from '../domain'
import { sizeWords } from '../lib/choose'
import { tasters } from '../lib/openings'
import { statusOf } from '../lib/shelf'
import { Section } from './bits'
import { Cover } from './Cover'
import { Beginning } from './LookInside'
import styles from '../styles'

/** Three unread books by their first lines, with nobody's name on them. A name is a reason to put a book off; a first line is a reason to go on. */
export function Tasters({ wpm, look, put }: { wpm: number; look: (id: string) => void; put: (b: Book) => void }) {
  const { lib, today } = useLibrary()
  const [round, setRound] = useState(() => Number(recall('taste')) || 0)
  const [told, setTold] = useState<ReadonlySet<string>>(() => new Set(Array.isArray(recall('told')) ? (recall('told') as string[]) : []))
  // What is on the table stays there while you put one on the pile.
  const known = lib.books.filter((b) => b.begins && !b.gone && statusOf(b) === 'unread').map((b) => b.id).join()
  const { three, all } = useMemo(() => tasters(lib, today, round), [known, today, round]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!three.length) return null
  const tell = (id: string) => { const next = new Set([...told, id]); setTold(next); keepFor('told', [...next]) }
  return (
    <Section title="First lines" icon={TextQuote} side={all > three.length && <button type="button" className={styles.small} onClick={() => { setRound(round + 1); keepFor('taste', round + 1) }}><Shuffle size={16} aria-hidden /> Three others</button>}>
      <p className={styles.quiet}>How {three.length === 1 ? 'a book' : `${three.length === 2 ? 'two' : 'three'} books`} on your Kobo {three.length === 1 ? 'begins' : 'begin'}. Read first, then see which {three.length === 1 ? 'it is' : 'they are'}.</p>
      <ul className={styles.tasters} key={round}>
        {three.map(({ book, text }) => {
          const b = lib.books.find((x) => x.id === book.id) ?? book
          return (
            <li key={b.id}>
              <Beginning text={text} />
              <div aria-live="polite">
                {told.has(b.id) ? (
                  <div className={styles.told}>
                    <Cover book={b} />
                    <div>
                      <b>{b.title}</b>
                      {b.author && <span>{b.author}</span>}
                      <small>{sizeWords(b, wpm)}</small>
                      <p className={styles.dealTools}><button type="button" className={styles.small} onClick={() => look(b.id)} aria-label={`Look inside ${b.title}`}><BookOpen size={16} aria-hidden /> Look inside</button>
                        <button type="button" className={styles.icon} aria-pressed={!!b.mine.next} aria-label={b.mine.next ? `Take ${b.title} off your pile` : `Add ${b.title} to your pile`} title={b.mine.next ? 'On your pile' : 'Add to your pile'} onClick={() => put(b)}>{b.mine.next ? <BookmarkCheck size={19} aria-hidden /> : <BookmarkPlus size={19} aria-hidden />}</button></p>
                    </div>
                  </div>
                ) : <button type="button" className={styles.plain} onClick={() => tell(b.id)}>Which book is it?</button>}
              </div>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
