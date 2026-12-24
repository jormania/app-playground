import { iceStyle } from '../lib/cut'
import { AppMark } from './marks'
import styles from './IcePlate.module.css'

/** An app's tile, small: a chip of its own ice, cut the way its tile is. Decoration beside its name. */
export function IcePlate({ app, size = 40 }) {
  return (
    <span className={`ice ${styles.plate}`} style={{ ...iceStyle(app), '--size': `${size}px` }} aria-hidden="true">
      <AppMark app={app} className={styles.mark} />
    </span>
  )
}
