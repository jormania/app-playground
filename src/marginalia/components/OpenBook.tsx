import { CalendarCheck, FileText, Hourglass } from 'lucide-react'
import type { Book, Note } from '../domain'
import { dayWords, hours, onDay } from '../../shared/words'
import { chapterOf, chapterWords, lastMarked } from '../lib/where'
import { pagesOf, roundTime, secsFor } from '../lib/shelf'
import { Facts } from './BookRow'
import { ForeEdge } from './ForeEdge'
import { Stroke, Words } from './Passage'
import styles from '../styles/objects.module.css'

/** Where you are: the place on one side of the fold, what you last marked on the other, and how far you are under both. */
export function OpenBook({ book: b, notes, today, open, pace, by, alone }: { today: string; /** The only one you are reading. */ alone: boolean; /** The day you'd be done with it, said. */ by?: string; book: Book; notes: Note[]; open: (id: string) => void; pace: { wpm: number; yours: boolean } }) {
  const [pages, left] = [pagesOf(b), secsFor(b, pace.wpm, true)]
  const marks = lastMarked(notes, 2)
  // The last one you marked, and one before it where both fit on a page.
  const shown = marks[0]?.on !== marks.at(-1)?.on || marks.reduce((n, m) => n + m.text.length + m.said.length, 0) > 420 ? marks.slice(-1) : marks
  const when = shown[0] && `You marked ${shown.length > 1 ? 'these' : 'this'} ${onDay(dayWords(shown[0].on, today))}`.trim()
  const next = (b.chapters ?? []).find((c) => c.at > b.percent / 100 + 0.002)
  return (
    <article className={styles.open}>
      <div className={styles.leaf} data-side="left">
        <p className={styles.by}><button type="button" onClick={() => open(b.id)}>{b.title}</button></p>
        <p className={styles.where}>{chapterOf(b) ?? `${b.percent}% in`}</p>
        <Facts down of={[
          !!pages && [FileText, `Page ${Math.max(1, Math.round((pages * b.percent) / 100))} of ${pages}`], left !== undefined && [Hourglass, `About ${hours(roundTime(left))} left${pace.yours ? ' at your pace' : ''}`],
          !!by && [CalendarCheck, `You’d finish around ${by}${alone ? '' : ', if you read only this one'}`],
        ]} />
      </div>
      <div className={styles.leaf} data-side="right">
        {shown.length ? shown.map((n, i) => (
          <div key={n.id} className={styles.marked}>
            {i === 0 && <p className={styles.when}>{when}</p>}
            <blockquote><Stroke seed={n.id} long={n.text.length} /><Words text={n.text.length > 380 ? `${n.text.slice(0, 360).replace(/\s+\S*$/, '')} …` : n.text} /></blockquote>
            {n.said && <p className={styles.hand}>{n.said}</p>}
          </div>
        )) : <p className={styles.blank}>Nothing marked yet. Your highlights will show up here.</p>}
      </div>
      <div className={styles.openEdge}>
        <ForeEdge book={b} notes={notes} />
        <p className={styles.pages}><span>{b.percent}%</span>{next && <span>Next: {chapterWords(next.title)}</span>}</p>
      </div>
    </article>
  )
}
