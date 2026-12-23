import { useEffect, useState } from 'react'
import { useServices } from '../app/services'
import { backupDue, lastBackup, saveBackup } from '../app/backup'
import { COPY_MARK } from '../notion/copy'
import { BackupReminder } from '../../shared/BackupReminder'

/** Once in a while, on This week: the shared line, by this app's own rule (four weeks, and some weeks heard). Each room keeps its own. */
export function BackupNudge() {
  const { repo, settings, room } = useServices()
  const [due, setDue] = useState(false)
  useEffect(() => {
    let live = true
    // The copy kept in Notion is a backup too (notion/copy.ts): the later of the two counts.
    void Promise.all([repo.weeks.all(), repo.marks.get(COPY_MARK)]).then(([weeks, copy]) => {
      const last = [lastBackup(), copy?.at].filter((x): x is string => Boolean(x)).sort().at(-1)
      if (live) setDue(backupDue(weeks.length, last))
    }, () => {})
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
