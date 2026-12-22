// Settings → Backup: Custom's routines, each practice's last setup and the
// preferences, which live only on this device. A session in progress stays out: it
// belongs to this phone and this minute. The loaders check every value as they read
// it (validate.js), so only the routines' shape is checked here.
import { createBackup } from '../../shared/backup'

const PREFIX = 'tempo:'

export const tempoBackup = createBackup({
  app: 'tempo',
  title: 'Tempo',
  includes: (key) => key.startsWith(PREFIX) && key !== `${PREFIX}active`,
  check: (values) => {
    const routines = values[`${PREFIX}routines`]
    return routines === undefined || routines === null
      || (Array.isArray(routines) && routines.every((r) => !!r && typeof r.name === 'string' && Array.isArray(r.steps)))
  },
})
