import { Button } from '../../ds'
import { useBackup } from '../../shared/useBackup'
import { lawBackup } from '../lib/backup'
import styles from './SettingsModal.module.css'

export function BackupSection() {
  const b = useBackup(lawBackup)
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>Backup</h3>
      <p className={styles.body}>
        Your season, record and streak are kept only on this device. A backup is one small file; your API key is never in it.
      </p>
      {b.pendingFrom ? (
        <>
          <p className={styles.body} role="status">Replace what is here with the backup from {b.pendingFrom}?</p>
          <div className={styles.actions}>
            <Button onClick={b.confirm}>Replace</Button>
            <Button variant="ghost" onClick={b.cancel}>Cancel</Button>
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          <Button variant="outline" onClick={b.save}>Save a backup</Button>
          <Button variant="ghost" onClick={b.choose}>Restore one</Button>
        </div>
      )}
      <input {...b.input} />
      {b.note && <p role="status" className={styles.body}>{b.note}</p>}
    </section>
  )
}
