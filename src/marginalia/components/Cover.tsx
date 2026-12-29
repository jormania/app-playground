import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { seen } from '../app/lights'
import { useLibrary } from '../app/state'
import type { Book } from '../domain'
import { bindingOf, clothOf, pick } from './jacket'
import styles from '../styles/objects.module.css'

/** The jacket the app draws for a book without a picture. Its words are set by the width of the jacket itself. */
export function Jacket({ author, title }: { author: string; title: string }) {
  const { cloth, ink, label } = clothOf(author, title)
  // A subtitle belongs on the title page.
  const short = title.replace(/\s*[:(–—].*$/, '') || title
  const longest = Math.max(...short.split(/\s+/).map((w) => w.length))
  const size = Math.min(short.length > 40 ? 10 : short.length > 22 ? 12.5 : 16, 118 / longest)
  const style = { '--cloth': cloth, '--ink': ink, '--label': label, '--size': `${size.toFixed(1)}cqw`, '--at': `${24 + pick(title, 5) * 13}%` } as CSSProperties
  return (
    <span className={styles.jacket} data-binding={bindingOf(author, title)} data-initial={(short.match(/\p{L}|\p{N}/u)?.[0] ?? '·').toUpperCase()} style={style} aria-hidden="true">
      <span><b>{short}</b>{author && <i>{author.split(', ')[0]}</i>}</span>
    </span>
  )
}
/** The cover. What is on its way shows as bare board, so that no cover turns into another. One far off the screen waits: on a phone each comes from Notion. */
export function Cover({ book, shared }: { book: Book; /** The one that travels from page to page. */ shared?: boolean }) {
  const { coverOf, coverNow } = useLibrary()
  const [url, setUrl] = useState<string | null>(() => coverNow(book.id))
  const [waiting, setWaiting] = useState(book.hasCover && !url)
  const box = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(!!url || !book.hasCover || typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (near || !box.current) return undefined
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setNear(true) }, { rootMargin: '700px 400px' })
    io.observe(box.current)
    return () => io.disconnect()
  }, [near])
  useEffect(() => {
    let here = true
    setUrl(coverNow(book.id))
    if (!near) return undefined
    void coverOf(book).then((u) => { if (here) { setUrl(u); setWaiting(false) } })
    return () => { here = false }
  }, [book.id, book.bytes, book.notionId, book.hasCover, coverOf, near]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={box} className={styles.cover} data-cover={book.id} data-shared={shared || undefined}>
      {url ? <img src={url} alt="" draggable={false} onLoad={(e) => seen(book.id, e.currentTarget)} onError={() => setUrl(null)} /> : !waiting && <Jacket author={book.author} title={book.title} />}
    </span>
  )
}
