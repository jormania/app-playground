import styles from '../../shared/panels.module.css'
import { IN_NOTION, KEEP_NOTHING, ON_DEVICE, inBackup, copiedNow, inflowIsHere } from '../lib/whereKept'
import own from './AllApps.module.css'

const list = (names) => new Intl.ListFormat('en-GB').format(names)
const titles = (apps) => list(apps.map((a) => a.title))

/** Under the Notion token: the apps a new device finds again by itself. */
export function InNotion() {
  const { there, here } = copiedNow()
  return (
    <section className={`${styles.panel} ${own.kept}`} aria-label="Kept in Notion">
      <h4>Kept in Notion</h4>
      <p>{titles(IN_NOTION)}.</p>
      <p className={styles.quiet}>Connect them on a new device and everything is there.</p>
      {inflowIsHere() && <p className={styles.quiet}>InFlow isn’t using Notion on this device, so what you enter here stays here, and is in the backup below.</p>}
      {there.length > 0 && <p className={styles.quiet}>{titles(there)} {there.length === 1 ? 'works' : 'work'} from this device and {there.length === 1 ? 'keeps' : 'keep'} a full copy in Notion, saved while the app is open. On a new device the app offers to restore it; The Long Listen does so in Settings, for each room.</p>}
      {here.length > 0 && <p className={styles.quiet}>Not connected on this device, so what {here.length === 1 ? 'it has' : 'they have'} is only here, and in the backup below: {titles(here)}.</p>}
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
      <dl>{ON_DEVICE.map((p) => <div key={p.id}><dt>{p.title}</dt><dd>{p.what}</dd></div>)}</dl>
      <p className={styles.quiet}>Nothing to keep: {titles(KEEP_NOTHING)}.</p>
    </section>
  )
}
