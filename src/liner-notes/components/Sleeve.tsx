import { useEffect, useState } from 'react'
import { seen } from '../app/lights'
import { useNotes } from '../app/state'
import type { Album } from '../domain'
import { DrawnSleeve } from './drawn'
import styles from '../styles/ui.module.css'

/** The cover, or a sleeve drawn for it where there is none. What is on its way shows as bare card, so that no cover turns into another. */
export function Sleeve({ album, shared }: { album: Album; /** The one that travels from page to page. */ shared?: boolean }) {
  const { coverOf, coverNow } = useNotes()
  const [url, setUrl] = useState<string | null>(() => coverNow(album.id))
  const [waiting, setWaiting] = useState(album.hasCover && !url)
  useEffect(() => {
    let here = true
    setUrl(coverNow(album.id))
    void coverOf(album).then((u) => { if (here) { setUrl(u); setWaiting(false) } })
    return () => { here = false }
    // A new reading may bring a new picture: the facts change with it.
  }, [album.id, album.lastSeen, album.notionId, album.hasCover, coverOf]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className={styles.sleeve} data-sleeve={album.id} data-shared={shared || undefined}>
      {url ? <img src={url} alt="" draggable={false} onLoad={(e) => seen(album.id, e.currentTarget)} onError={() => setUrl(null)} /> : !waiting && <DrawnSleeve artist={album.artist} title={album.title} />}
    </span>
  )
}
