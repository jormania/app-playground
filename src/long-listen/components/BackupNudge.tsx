import { useEffect, useState } from 'react'
import { useServices } from '../app/services'
import { backupDue, lastBackup, saveBackup } from '../app/backup'
import { BackupReminder } from '../../shared/BackupReminder'

/** Once in a while, on This week: the shared line, by this app's own rule (four weeks, and some weeks heard). Each room keeps its own. */
export function BackupNudge() {
  const { repo, settings, room } = useServices()
  const [due, setDue] = useState(false)
  useEffect(() => {
    let live = true
    void repo.weeks.all().then((weeks) => { if (live) setDue(backupDue(weeks.length, lastBackup())) }, () => {})
    return () => { live = false }
  }, [repo])
  if (!due) return null
  return (
    <BackupReminder
      app={`long-listen-${room}`} worth due what="your journey"
      source={{ last: () => lastBackup() ?? null, save: () => saveBackup(repo, settings.timeZone) }}
    />
  )
}
