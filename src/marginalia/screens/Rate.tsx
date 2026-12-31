import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarCheck, Clock, PencilLine } from 'lucide-react'
import { Back, Leds } from '../../collection/bits'
import { dayWords, hours, plural } from '../../shared/words'
import { useLibrary } from '../app/state'
import { passedOver, passOver } from '../components/AskRating'
import { Figures, Verdicts } from '../components/bits'
import { Facts } from '../components/BookRow'
import { Cover } from '../components/Cover'
import { Passage } from '../components/Passage'
import type { Library } from '../domain'
import { tallyOf, unrated } from '../lib/rate'
import { tickedOff } from '../lib/shelf'
import styles from '../styles'

/** Those you skipped before come after the ones you were never asked about. */
const lineUp = (lib: Library) => { const passed = passedOver(); const all = unrated(lib); return [...all.filter((b) => !passed.has(b.id)), ...all.filter((b) => passed.has(b.id))].map((b) => b.id) }

/** Every finished book you never judged, one at a time and one tap each. What you marked in it stands by, to bring it back. */
export function Rate({ back, open }: { back: () => void; open: (id: string) => void }) {
  const { lib, today, say } = useLibrary()
  // The line stays as it was when you came, so you can go back along it.
  const [line, setLine] = useState(() => lineUp(lib))
  const [at, setAt] = useState(0)
  const books = line.flatMap((id) => { const b = lib.books.find((x) => x.id === id); return b ? [b] : [] })
  const b = books[at]
  const skipped = books.filter((x) => !x.mine.verdict).length
  const on = () => { setAt(at + 1); window.scrollTo?.({ top: 0 }) }
  const head = <><Back onClick={back} /><h1 className={styles.title}>What did you think?</h1></>
  if (!books.length) return <>{head}<p className={styles.empty}>You’ve said what you thought of every book you’ve finished. The next one you finish will be asked about on <i>Reading</i>.</p></>
  if (!b) {
    const n = tallyOf(books)
    return (
      <>
        {head}
        <p className={styles.lead}>{skipped === books.length ? 'You skipped them all. They’ll keep.' : skipped ? `That’s ${plural(books.length - skipped, 'book')} rated. You skipped ${skipped}.` : `That’s all ${books.length === 1 ? 'there was' : `${books.length} of them`}.`}</p>
        {skipped < books.length && <Figures of={[{ n: String(n.loved), of: 'loved' }, { n: String(n.liked), of: 'liked' }, { n: String(n['so-so']), of: 'so-so' }]} />}
        <div className={styles.actions}><a className={styles.main} href="#/next/kobo">See what to read next <ArrowRight size={18} aria-hidden /></a>{skipped > 0 && <button type="button" className={styles.plain} onClick={() => { setLine(lineUp(lib)); setAt(0) }}>Go through the {skipped === 1 ? 'one' : skipped} you skipped</button>}</div>
      </>
    )
  }
  const marks = lib.notes.filter((x) => x.book === b.id)
  // A star is your own word that it mattered; then what you wrote something beside; and short enough to take in at a glance.
  const mark = [...marks].filter((x) => x.text && x.text.length < 420).sort((x, y) => Number(!!y.star) - Number(!!x.star) || Number(!!y.said) - Number(!!x.said) || y.text.length - x.text.length)[0]
  const off = tickedOff(lib.books).has(b.id)
  return (
    <>
      {head}
      <div className={styles.along}><Leds part={at / books.length} /><p className={styles.quiet} aria-live="polite">{at + 1} of {books.length}</p></div>
      <article className={styles.rate} key={b.id}>
        <button type="button" className={styles.dealCover} data-book={b.id} aria-label={`Open ${b.title}`} onClick={() => open(b.id)}><Cover book={b} /></button>
        <div>
          <h2>{b.title}</h2>
          {b.author && <p className={styles.dealBy}>{b.author}</p>}
          <Facts of={[!!b.finished && !off && [CalendarCheck, `Finished ${dayWords(b.finished, today)}`], b.secsRead >= 1800 && [Clock, `${hours(b.secsRead)} spent in it`], marks.length > 0 && [PencilLine, plural(marks.length, 'note')]]} />
          <Verdicts big value={b.mine.verdict} pick={(verdict) => { say(b.id, { verdict }); const p = passedOver(); if (p.delete(b.id)) passOver(p); on() }} />
          <p className={styles.acts}>
            {at > 0 && <button type="button" className={styles.small} onClick={() => setAt(at - 1)}><ArrowLeft size={16} aria-hidden /> The one before</button>}
            <button type="button" className={styles.small} onClick={() => { if (!b.mine.verdict) passOver(new Set([...passedOver(), b.id])); on() }}>{b.mine.verdict ? 'Keep it' : 'Skip it'}</button>
          </p>
        </div>
      </article>
      {mark && <div className={styles.recalled}><h3>You marked in it</h3><Passage key={mark.id} note={mark} quiet /></div>}
    </>
  )
}
