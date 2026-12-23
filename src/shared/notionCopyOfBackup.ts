import type { Backup, BackupFile } from './backup'
import type { CopySize, CopySource } from './notionCopy'

/** An app's `createBackup` as what `createNotionCopy` keeps: the same file, checked by the same rules. */
export function backupCopy(
  backup: Backup, size: (get: (key: string) => any, keys: string[]) => CopySize,
): Pick<CopySource<BackupFile>, 'build' | 'rows' | 'size' | 'read' | 'put' | 'restart'> {
  return {
    build: () => { const f = backup.build(); return Object.keys(f.data).length ? f : null },
    rows: (f) => Object.entries(f.data).sort(([a], [b]) => (a < b ? -1 : 1)),
    size: (f) => size((key) => { try { return JSON.parse(f.data[key] ?? 'null') } catch { return null } }, Object.keys(f.data)),
    read: (data) => { const r = backup.parse(JSON.stringify(data)); return r.ok ? { ok: true, value: r.file } : r },
    put: (f) => { if (!backup.restore(f)) throw new Error('The copy doesn’t fit on this device. Nothing here was changed.') },
    // Every screen reads its state from localStorage as it opens.
    restart: () => window.location.reload(),
  }
}
