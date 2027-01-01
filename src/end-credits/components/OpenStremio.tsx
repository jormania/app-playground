import { Play } from 'lucide-react'
import { epOf, keyWords } from '../lib/names'
import { halfway } from '../lib/shelf'
import { inStremio, onAndroid } from '../lib/stremio'
import type { Item } from '../lib/view'
import styles from '../styles'

/** The episode you would go on with: the one you stopped in, or else the next. */
const upNext = (i: Item): string | undefined => (i.t.kind === 'film' ? undefined : (halfway(i) && i.t.stremio?.at) || (i.state !== 'seen' ? i.next : undefined) || undefined)
/** The way to watch it. `on` is for the corner of a poster, where there is room for the sign alone. */
export function OpenStremio({ item: i, on }: { item: Item; on?: boolean }) {
  const next = upNext(i)
  const link = inStremio(i.t, next ? epOf(next) : undefined)
  if (!link) return null
  const away = onAndroid() ? {} : { target: '_blank', rel: 'noopener noreferrer' }
  return on
    ? <a className={styles.playOn} href={link} {...away} aria-label={`Open ${i.t.title} in Stremio`} title="Open in Stremio"><Play size={18} fill="currentColor" aria-hidden /></a>
    : <a className={styles.main} href={link} {...away}><Play size={18} fill="currentColor" aria-hidden /><span>Open in Stremio{next && <small>{keyWords(next)}</small>}</span></a>
}
