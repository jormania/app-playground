import { type CSSProperties } from 'react'
import { lightOf, useLights } from '../app/lights'
import type { Light } from '../../shared/coverLight'
import type { Book } from '../domain'
import { pagesOf, statusOf, STATUS_NAME } from '../lib/shelf'
import { clothOf, pick } from './jacket'
import styles from '../styles/objects.module.css'

/** How light a spine made from a cover may be: dark enough for white words, or light enough for dark ones, and nothing between. */
export const DEPTHS = [0.32, 0.4, 0.47, 0.36, 0.86, 0.44, 0.9]
/** The colours of a spine. A book whose jacket is drawn has that jacket's own cloth. */
export function dress(b: Book, l: Light = lightOf(b)) {
  if (!b.hasCover) { const { cloth, ink } = clothOf(b.author, b.title); return { '--spine': cloth, '--on-spine': ink } }
  const depth = DEPTHS[pick(b.title, DEPTHS.length)]
  const pale = depth > 0.7
  return { '--spine': `oklch(${depth} ${Math.min(l.c, pale ? 0.05 : 0.12).toFixed(3)} ${l.h.toFixed(0)})`, '--on-spine': pale ? '#161b26' : '#ffffff' }
}
/** As wide as the book is long: 100 pages a finger, 1,000 a fist. */
export const spineWidth = (pages: number | undefined) => Math.round(Math.max(20, Math.min(62, 14 + (pages ?? 220) ** 0.62 * 0.66)))

function Spine({ book: b, open }: { book: Book; open: (id: string) => void }) {
  const [status, pages] = [statusOf(b), pagesOf(b)]
  const w = spineWidth(pages)
  const tall = 150 + pick(b.author + b.title, 6) * 9
  const name = b.author.split(', ')[0].split(' ').at(-1) ?? ''
  // The author's name goes on where there is room for it beside the title.
  const roomy = w > 25 && b.title.length * 7 + name.length * 6.6 + 8 < tall - 26
  const style = { '--w': `${w}px`, '--tall': `${tall}px`, ...dress(b) } as CSSProperties
  return (
    <button type="button" className={styles.spine} style={style} data-status={status} data-book={b.id} data-cover={b.id} onClick={() => open(b.id)}
      aria-label={`${b.title}${b.author ? `, ${b.author}` : ''}. ${status === 'reading' ? `${b.percent}% read` : STATUS_NAME[status]}`} title={`${b.title}${b.author ? `\n${b.author}` : ''}`}>
      <span><b>{b.title}</b>{roomy && name && <i>{name}</i>}</span>
    </button>
  )
}

/** Books on their shelves, on as many lines as they need. */
export function Bookcase({ books, open }: { books: Book[]; open: (id: string) => void }) {
  useLights()
  return <div className={styles.case}>{books.map((b) => <Spine key={b.id} book={b} open={open} />)}</div>
}
