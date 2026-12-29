import type { CSSProperties } from 'react'
import type { Book, Note } from '../domain'
import { hours } from '../../shared/words'
import { inBookOrder, pagesOf, roundTime, secsFor } from '../lib/shelf'
import { Cover } from './Cover'
import { ForeEdge } from './ForeEdge'
import { Stroke, Words } from './Passage'
import styles from '../styles/objects.module.css'

/** What you are in the middle of, lying open: as thick on the left as what you have read, on the right as what is left. */
export function OpenBook({ book: b, notes, open, pace, by }: { /** The day you'd be done with it, said. */ by?: string; book: Book; notes: Note[]; open: (id: string) => void; pace: { wpm: number; yours: boolean } }) {
  const [pages, left] = [pagesOf(b), secsFor(b, pace.wpm, true)]
  const marks = inBookOrder(notes.filter((n) => n.text)).slice(-2)
  // The last one you marked, and one before it where both fit on a page.
  const shown = marks.reduce((n, m) => n + m.text.length + m.said.length, 0) > 420 ? marks.slice(-1) : marks
  const next = (b.chapters ?? []).find((c) => c.at > b.percent / 100 + 0.002)
  const thick = (part: number) => `${Math.round(3 + part * Math.min(22, 8 + (pages ?? 300) / 45))}px`
  return (
    <article className={styles.open} style={{ '--before': thick(b.percent / 100), '--after': thick(1 - b.percent / 100) } as CSSProperties}>
      <div className={styles.leaf} data-side="left">
        <button type="button" className={styles.openCover} onClick={() => open(b.id)} aria-label={`Open the page of ${b.title}`} data-book={b.id}><Cover book={b} /></button>
        <div className={styles.openText}>
          <h1><button type="button" onClick={() => open(b.id)}>{b.title}</button></h1>
          <p className={styles.by}>{b.author}</p>
          <p className={styles.where}>{b.chapter ?? 'You’re'}{b.chapter ? <span>, {b.percent}% in</span> : ` ${b.percent}% in`}</p>
          {left !== undefined && <p className={styles.leftTo}>About {hours(roundTime(left))} left{pace.yours && ' at your pace'}{by && `, so done around ${by}`}</p>}
        </div>
        {pages && <span className={styles.folio}>{Math.max(1, Math.round((pages * b.percent) / 100))}</span>}
      </div>
      <div className={styles.leaf} data-side="right">
        {shown.length ? shown.map((n) => (
          <div key={n.id} className={styles.marked}>
            <blockquote><Stroke seed={n.id} long={n.text.length} /><Words text={n.text.length > 380 ? `${n.text.slice(0, 360).replace(/\s+\S*$/, '')} …` : n.text} /></blockquote>
            {n.said && <p className={styles.hand}>{n.said}</p>}
          </div>
        )) : <p className={styles.blank}>{b.about ? `${b.about.slice(0, 300)}${b.about.length > 300 ? '…' : ''}` : 'Nothing marked yet. What you highlight on the Kobo shows up here.'}</p>}
        {next && <p className={styles.upNext}>Next: {next.title}</p>}
        {pages && <span className={styles.folio}>{pages}</span>}
      </div>
      <div className={styles.openEdge}><ForeEdge book={b} notes={notes} small /></div>
    </article>
  )
}
