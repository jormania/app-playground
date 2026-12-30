import { useMemo, type CSSProperties } from 'react'
import { useWidth } from '../../shared/useWidth'
import type { Book } from '../domain'
import type { OnShelf } from '../lib/row'
import { sizeOf, stand, Standing } from './Bookshelf'
import styles from '../styles/shelf.module.css'

const TITLES: [string, string, number][] = [['The Salt Road', 'Ines Varga', 310], ['Small Weather', 'Tomas Reed', 180], ['A Map of Rooms', 'Lena Osk', 420], ['Winter Ledger', 'Paul Adair', 260], ['Harbour Lights', 'Mira Sole', 540], ['The Long Orchard', 'Edda Finch', 220], ['Notes on Rain', 'Cyril Moss', 150], ['Glass Hours', 'Nadia Berg', 380], ['The Ferryman’s Daughter', 'Osric Lane', 330], ['Quiet Machines', 'Hana Voss', 240], ['Eleven Letters', 'Jonas Pryde', 200], ['The Blue Atlas', 'Vera Quill', 610], ['Under the Elms', 'Rosa Thorne', 290]]
/** Before anything is read: books nobody wrote, standing where yours will. */
const ROW = TITLES.map(([title, author, pages], i): OnShelf => ({ of: 'unread', book: { id: `empty${i}`, kobo: '', title, author, pages, format: 'EPUB', status: 'unread', percent: 0, secsRead: 0, added: '', tags: [], shelves: [], mine: {}, gone: null, hasCover: false } as Book }))
const FRONT = 6

export function EmptyShelf() {
  const [box, width] = useWidth<HTMLDivElement>(360)
  const tall = Math.round(Math.max(150, Math.min(230, width * 0.5)))
  const sizes = useMemo(() => ROW.map((x) => sizeOf(x.book, tall)), [tall])
  return (
    <div className={styles.shelf} aria-hidden="true" style={{ '--tall': `${tall}px` } as CSSProperties}>
      <div ref={box} className={styles.stage}><div className={styles.floor}><Standing row={ROW} sizes={sizes} at={FRONT} still={stand(sizes, FRONT, 0, ROW.length - 1)} /></div></div>
    </div>
  )
}
