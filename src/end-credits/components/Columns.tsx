import { useState } from 'react'
import styles from '../styles'

export interface Column { id: string; name: string; long: string; n: number; /** In words: "12 films and episodes, about 9 h". */ says: string }
/** How many in each month, weekday or hour: one light a column. The fullest carries its number, and pointing at any other says its own under them. */
export function Columns({ of, title, tight, quiet }: { of: Column[]; title: string; /** So many that only some are named. */ tight?: boolean; quiet?: string }) {
  const [at, setAt] = useState<string | null>(null)
  const most = Math.max(1, ...of.map((c) => c.n))
  const top = of.find((c) => c.n === most)
  const now = of.find((c) => c.id === at)
  return (
    <figure className={styles.bars}>
      <figcaption>{title}</figcaption>
      <div role="group" aria-label={title} onPointerLeave={() => setAt(null)}>
        {of.map((c, i) => (
          <button key={c.id} type="button" aria-label={`${c.long}: ${c.says}`} data-at={at === c.id || undefined} onPointerEnter={() => setAt(c.id)} onFocus={() => setAt(c.id)} onBlur={() => setAt(null)} onClick={() => setAt(c.id)}>
            <span>{c === top && c.n > 0 && <small>{c.n}</small>}<i style={{ height: c.n ? `max(3px, ${((c.n / most) * 100).toFixed(1)}%)` : 0 }} /></span>
            <b aria-hidden="true">{!tight || i % 4 === 0 ? c.name : ''}</b>
          </button>
        ))}
      </div>
      <p className={styles.quiet} aria-hidden="true">{now ? <><b>{now.long}.</b> {now.says}</> : quiet ?? '\u00a0'}</p>
    </figure>
  )
}
