import type { ReactNode } from 'react'
import type { Title } from '../domain'
import { Poster } from './Poster'
import styles from '../styles'

export { Back, FirstFew, Halves, More, PageHead, Panel, type Beside } from '../../collection/bits'

/** A title in a grid of posters, with a few words under it. */
export function PosterCard({ title: t, open, part, under, note }: { title: Title; open: (id: string) => void; /** How far you are, as a line at its foot. */ part?: number; under?: ReactNode; /** In the colour for what is missing. */ note?: ReactNode }) {
  return (
    <button type="button" className={styles.posterCard} onClick={() => open(t.id)} data-title={t.id}>
      <span className={styles.posterHold}><Poster title={t} />{part !== undefined && part > 0 && part < 1 && <span className={styles.sofar}><i style={{ width: `${Math.round(part * 100)}%` }} /></span>}</span>
      <span className={styles.posterWords}><b>{t.title}</b>{under && <span>{under}</span>}{note && <em>{note}</em>}</span>
    </button>
  )
}
/** A few numbers side by side, each with what it counts. */
export const Figures = ({ of }: { of: readonly { n: string; of: string; more?: string }[] }) => <ul className={styles.figures}>{of.map((f) => <li key={f.of}><strong>{f.n}</strong><span>{f.of}</span>{f.more && <small>{f.more}</small>}</li>)}</ul>
