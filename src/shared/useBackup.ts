import { useRef, useState, type ChangeEvent } from 'react'
import type { Backup, BackupFile } from './backup'

const SAVED = {
  shared: 'Backup shared.',
  downloaded: 'Backup saved to your downloads.',
  cancelled: null,
  empty: 'There’s nothing to back up yet.',
} as const

/**
 * The React side of backup.ts: what the two buttons do, the file input behind the
 * second, and the question asked before anything is replaced. Each app draws its own
 * buttons. After a restore the page reloads: every screen reads its state from
 * localStorage as it opens, so that picks it all up at once.
 */
export function useBackup(backup: Backup, { reload = () => window.location.reload() }: { reload?: () => void } = {}) {
  const [note, setNote] = useState<string | null>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  return {
    /** What just happened, to show under the buttons. */
    note,
    save: async () => {
      setPending(null)
      setNote(SAVED[await backup.save()])
    },
    choose: () => inputRef.current?.click(),
    /** Spread on a hidden `<input>`. */
    input: {
      ref: inputRef,
      type: 'file',
      accept: '.json,application/json',
      hidden: true,
      'aria-label': 'Backup file',
      onChange: async (e: ChangeEvent<HTMLInputElement>) => {
        const chosen = e.target.files?.[0]
        e.target.value = '' // so the same file can be chosen again
        if (!chosen) return
        const r = backup.parse(await chosen.text())
        setNote(r.ok ? null : r.error)
        setPending(r.ok ? r.file : null)
      },
    },
    /** The day of the backup waiting for a yes, as a person reads it; null when none is. */
    pendingFrom: pending && new Date(pending.exportedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    confirm: () => {
      if (!pending) return
      if (backup.restore(pending)) reload()
      else setNote('That backup didn’t fit on this device, so nothing was changed.')
      setPending(null)
    },
    cancel: () => setPending(null),
  }
}
