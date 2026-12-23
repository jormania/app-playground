import styles from '../../shared/panels.module.css'
import { IN_NOTION, KEEP_NOTHING, ON_DEVICE, inBackup, inflowIsHere, listenIsHere } from '../lib/whereKept'
import own from './AllApps.module.css'

const list = (names) => new Intl.ListFormat('en-GB').format(names)
const titles = (apps) => list(apps.map((a) => a.title))

/** Under the Notion token: the apps a new device finds again by itself. */
export function InNotion() {
  return (
    <section className={`${styles.panel} ${own.kept}`} aria-label="Kept in Notion">
      <h4>Kept in Notion</h4>
      <p>{titles(IN_NOTION)}.</p>
      <p className={styles.quiet}>Connect them on a new device and everything is there.</p>
      {inflowIsHere() && <p className={styles.quiet}>InFlow isn’t using Notion on this device, so what you enter here stays here, and is in the backup below.</p>}
      <p className={styles.quiet}>{listenIsHere()
        ? 'The Long Listen isn’t connected to Notion on this device, so both its rooms are only here, and in the backup below.'
        : 'The Long Listen works from this device and keeps a full copy of each room in Notion, saved while that room is open. On a new device, open its Settings in each room to restore it. It is in the backup below too.'}</p>
      <p className={styles.quiet}>The server also keeps Wanderlist’s reminder settings, Click Deck’s last price check and Marquee’s record of its venues.</p>
    </section>
  )
}

/** In the Backup section, by its buttons: whose data the file holds. */
export function Scope() {
  const parts = inBackup().filter((p) => p.id !== 'long-listen-side').map((p) => (p.id === 'long-listen' ? `${p.title} (both rooms)` : p.title))
  return <p><strong className={own.strong}>In the backup:</strong> {list(parts)}. An app you haven’t used here is left out.</p>
}

/** Over the backup: what would be lost with this browser. */
export function OnDevice() {
  return (
    <section className={`${styles.panel} ${own.kept}`} aria-label="Only on this device">
      <h3 className={styles.title}>Only on this device</h3>
      <p>Clearing this browser’s data, or losing the device, loses these. The backup below holds them all.</p>
      <dl>{ON_DEVICE.map((p) => <div key={p.id}><dt>{p.title}</dt><dd>{p.onlyHere ?? p.what}</dd></div>)}</dl>
      <p className={styles.quiet}>Nothing to keep: {titles(KEEP_NOTHING)}.</p>
    </section>
  )
}
