import { saveFile, type SaveResult } from '../../shared/backup'
import { stamp } from '../lib/download'
import { useMatDays } from './state'

/**
 * Save a backup the way the phone does it best: the share sheet where files can be
 * shared (Drive is two taps away on Android), a download everywhere else. It only
 * counts as saved once it was shared or downloaded, so a dismissed sheet leaves the
 * reminder in place. Settings says how it went itself; elsewhere a toast does.
 */
export function useSaveBackup({ quiet = false } = {}): () => Promise<SaveResult> {
  const { exportBackup, markBackedUp, toast } = useMatDays()
  return async () => {
    const b = await exportBackup()
    const r = await saveFile(`mat-days-backup-${stamp()}.json`, JSON.stringify(b, null, 2), 'Mat Days backup')
    if (r === 'cancelled') return r
    markBackedUp(b.exportedAt)
    if (!quiet) toast(r === 'shared' ? 'Backup shared' : 'Backup saved to your downloads', 'success')
    return r
  }
}
