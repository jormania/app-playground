import type { Book, Note } from '../domain'
import styles from '../styles/objects.module.css'

/** The book from the side: what is read, where its chapters begin, and a red mark for each passage you marked. */
export function ForeEdge({ book: b, notes, to, small }: { book: Book; notes: Note[]; /** Pressed on a mark. */ to?: (n: Note) => void; small?: boolean }) {
  const at = (x: number) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`
  const placed = notes.filter((n) => n.at !== undefined)
  const cuts = (b.chapters ?? []).filter((c) => c.at > 0.004 && c.at < 0.996)
  return (
    <div className={styles.edge} data-small={small || undefined} role="group" aria-label={`${b.percent}% read${placed.length ? `, ${placed.length} places marked` : ''}`}>
      <span className={styles.edgeRead} style={{ width: `${b.percent}%` }} />
      {cuts.length < 90 && cuts.map((c, i) => <i key={i} style={{ left: at(c.at) }} title={small ? undefined : c.title} />)}
      {placed.map((n) => (to && !small ? <button key={n.id} type="button" style={{ left: at(n.at!) }} onClick={() => to(n)} aria-label={`Note at ${Math.round(n.at! * 100)}%${n.chapter ? `, ${n.chapter}` : ''}`} title={n.chapter} /> : <b key={n.id} style={{ left: at(n.at!) }} />))}
    </div>
  )
}
