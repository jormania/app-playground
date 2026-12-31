import { useEffect, useMemo, useRef, useState } from 'react'
import { BookmarkCheck, BookmarkPlus, BookOpen, Shuffle } from 'lucide-react'
import { Back } from '../../collection/bits'
import { keepFor, recall } from '../app/nav'
import { useLibrary } from '../app/state'
import { Cover } from '../components/Cover'
import { Beginning, LookInside } from '../components/LookInside'
import { knowingOf, sizeWords } from '../lib/choose'
import { openings, tasteOfIt } from '../lib/openings'
import styles from '../styles'

interface At { /** The one on the page. */ id?: string; told?: boolean; /** What came by already. */ seen: string[] }
/**
 * Unread books by how they begin, one at a time, with nobody's name on them until you ask. A name is a reason to put a book
 * off; a first line is a reason to go on. It stood on Next, three at once, and was in the way there (the owner, 2026-12-31).
 */
export function FirstLines({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today, say } = useLibrary()
  const [at, setAt_] = useState<At>(() => { const x = recall('lines') as At | undefined; return Array.isArray(x?.seen) ? x : { seen: [] } })
  const [inside, setInside] = useState(false)
  const setAt = (x: At) => { setAt_(x); keepFor('lines', x) }
  const all = useMemo(() => openings(lib, today), [lib, today])
  const knowing = useMemo(() => knowingOf(lib, today), [lib, today])
  // The answer is what you pressed for: after a long opening on a phone it would come up behind the menu.
  const answer = useRef<HTMLDivElement>(null)
  const asked = useRef(false)
  useEffect(() => { if (asked.current && at.told) { asked.current = false; answer.current?.focus({ preventScroll: true }); answer.current?.scrollIntoView?.({ block: 'center' }) } }, [at.told])
  // What is on the page stays there when it goes on the pile.
  const kept = lib.books.find((b) => b.id === at.id && !b.gone)
  const b = kept && tasteOfIt(kept) ? kept : all.find((x) => !at.seen.includes(x.id)) ?? all[0]
  const text = b && tasteOfIt(b)
  if (!b || !text) return <><Back onClick={back} /><h1 className={styles.title}>First lines</h1><p className={styles.empty}>Here you can choose a book by how it begins. None of your unread books has an opening to show yet. Read the Kobo again to look for them.</p></>
  const told = !!at.told && at.id === b.id
  const others = all.filter((x) => x.id !== b.id)
  const another = () => {
    const seen = [...at.seen, b.id]
    const left = others.filter((x) => !seen.includes(x.id))
    // All of them have come by: start over.
    setAt(left.length ? { id: left[0].id, seen } : { id: others[0].id, seen: [b.id] })
    window.scrollTo?.({ top: 0 })
  }
  return (
    <>
      <Back onClick={back} />
      <h1 className={styles.title}>First lines</h1>
      <p className={styles.quiet}>How one of your unread books begins. Read first, then see which it is.</p>
      <div className={styles.opening} key={b.id}>
        <Beginning text={text} />
        {told && (
          <div className={styles.told} ref={answer} tabIndex={-1}>
            <button type="button" className={styles.toldCover} data-book={b.id} onClick={() => setInside(true)} tabIndex={-1} aria-hidden="true"><Cover book={b} /></button>
            <div>
              <b>{b.title}</b>
              {b.author && <span>{b.author}</span>}
              <small>{sizeWords(b, knowing.wpm)}</small>
            </div>
          </div>
        )}
      </div>
      <p className={styles.actions}>
        {told ? <>
          <button type="button" className={styles.plain} aria-pressed={!!b.mine.next} onClick={() => say(b.id, { next: b.mine.next ? undefined : true })}>{b.mine.next ? <><BookmarkCheck size={18} aria-hidden /> On your pile</> : <><BookmarkPlus size={18} aria-hidden /> Add to your pile</>}</button>
          <button type="button" className={styles.plain} onClick={() => setInside(true)}><BookOpen size={18} aria-hidden /> Look inside</button>
        </> : <button type="button" className={styles.plain} onClick={() => { asked.current = true; setAt({ ...at, id: b.id, told: true }) }}>Which book is it?</button>}
        {others.length > 0 && <button type="button" className={styles.plain} onClick={another}><Shuffle size={18} aria-hidden /> Another opening</button>}
      </p>
      {inside && <LookInside book={b} why={[]} close={() => setInside(false)} open={open} />}
    </>
  )
}
