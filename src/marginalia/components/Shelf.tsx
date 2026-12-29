import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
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
  if (!b.hasCover) { const { cloth, ink, label } = clothOf(b.author, b.title); return { '--spine': cloth, '--on-spine': ink, '--band': label } }
  const depth = DEPTHS[pick(b.title, DEPTHS.length)]
  const pale = depth > 0.7
  return { '--spine': `oklch(${depth} ${Math.min(l.c, pale ? 0.05 : 0.12).toFixed(3)} ${l.h.toFixed(0)})`, '--on-spine': pale ? '#161b26' : '#ffffff', '--band': `oklch(${pale ? depth - 0.2 : depth + 0.16} ${Math.min(l.c2, 0.11).toFixed(3)} ${l.h2.toFixed(0)})` }
}
/** As wide as the book is long: 100 pages a hair over a finger, 1,000 a fist. */
export const spineWidth = (pages: number | undefined) => Math.round(Math.max(20, Math.min(62, 14 + (pages ?? 220) ** 0.62 * 0.66)))

function Spine({ book: b, open }: { book: Book; open: (id: string) => void }) {
  const [status, pages] = [statusOf(b), pagesOf(b)]
  const w = spineWidth(pages)
  const tall = 150 + pick(b.author + b.title, 6) * 9
  const name = b.author.split(', ')[0].split(' ').at(-1) ?? ''
  // The author's name goes on where there is room for it beside the title.
  const roomy = w > 25 && b.title.length * 7 + name.length * 6.6 + 8 < tall - 26
  const style = { '--w': `${w}px`, '--tall': `${tall}px`, '--read': `${b.percent}%`, ...dress(b) } as CSSProperties
  return (
    <button type="button" className={styles.spine} style={style} data-status={status} data-look={pick(b.author || b.title, 4)} data-book={b.id} data-cover={b.id} onClick={() => open(b.id)}
      aria-label={`${b.title}${b.author ? `, ${b.author}` : ''}. ${status === 'reading' ? `${b.percent}% read` : STATUS_NAME[status]}`} title={`${b.title}${b.author ? `\n${b.author}` : ''}`}>
      <span><b>{b.title}</b>{roomy && name && <i>{name}</i>}</span>
    </button>
  )
}

export interface Stretch { name: string; books: Book[] }
/** One long shelf to go along, its stretches named on the board under them. */
export const Shelf = memo(function Shelf({ stretches, open }: { stretches: Stretch[]; open: (id: string) => void }) {
  useLights()
  const row = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ left: false, right: false })
  useEffect(() => {
    const el = row.current
    if (!el) return undefined
    const see = () => setEnds((e) => { const n = { left: el.scrollLeft > 4, right: el.scrollLeft < el.scrollWidth - el.clientWidth - 4 }; return n.left === e.left && n.right === e.right ? e : n })
    see()
    el.addEventListener('scroll', see, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(see)
    ro?.observe(el)
    return () => { el.removeEventListener('scroll', see); ro?.disconnect() }
  }, [stretches])
  const along = (d: number) => row.current?.scrollBy?.({ left: d * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className={styles.shelfWrap} data-left={ends.left || undefined} data-right={ends.right || undefined}>
      <div className={styles.shelf} ref={row}>
        {stretches.map((s) => (
          <section key={s.name} aria-label={s.name || 'Books'}>
            <div className={styles.standing}>{s.books.map((b) => <Spine key={b.id} book={b} open={open} />)}</div>
            {s.name && <p><span>{s.name}</span></p>}
          </section>
        ))}
      </div>
      {ends.left && <button type="button" className={styles.along} data-to="left" aria-label="Back along the shelf" onClick={() => along(-1)}><ChevronLeft size={22} aria-hidden /></button>}
      {ends.right && <button type="button" className={styles.along} data-to="right" aria-label="Further along the shelf" onClick={() => along(1)}><ChevronRight size={22} aria-hidden /></button>}
    </div>
  )
})
/** The same books in a bookcase: as many shelves as they need. */
export function Bookcase({ books, open }: { books: Book[]; open: (id: string) => void }) {
  useLights()
  return <div className={styles.case}>{books.map((b) => <Spine key={b.id} book={b} open={open} />)}</div>
}
