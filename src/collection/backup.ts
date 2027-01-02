import type { KeyValueStore } from '../shared/kvStore'
import { dayStamp, saveFile, type BackupSource, type SaveResult } from '../shared/backup'
import { readJson, writeJson } from '../shared/storage'

type Checked<F> = { ok: true; value: F } | { ok: false; error: string }
/** The Cabinet opens an app's data without the app: nothing of React may come along with this. */
export interface DeviceBackup<F> {
  build: () => Promise<F | null>
  check: (raw: unknown) => Checked<F>
  put: (f: F) => Promise<void>
  last: () => string | null
  mark: (at: string) => void
}
/** Tells every open tab of an app that its library was changed from outside it. */
export const announce = (channel: string) => { if (typeof BroadcastChannel === 'undefined') return; const c = new BroadcastChannel(channel); c.postMessage('changed'); c.close() }

/** How each of the three backs itself up on this device. What goes in, and what is checked before it is put back, is the app's. */
export function deviceBackupOf<F extends { exportedAt: string }, L>({ app, store, library, fileOf, check, restored, also }: {
  /** "liner-notes": its channel, and where the day of the last one is. */ app: string
  store: KeyValueStore
  /** Where the library is in the store. */ library: string
  fileOf: (l: L) => F | null
  check: (raw: unknown) => Checked<F>
  restored: (f: F) => L
  /** What else is put back. */ also?: (f: F) => void
}): DeviceBackup<F> {
  const last = `backup:last:${app}`
  return {
    build: async () => { const l = await store.get<L>(library); return l ? fileOf(l) : null },
    check,
    put: async (f) => { await store.set(library, restored(f)); also?.(f); announce(app) },
    last: () => readJson<string | null>(last, null),
    mark: (at) => { writeJson(last, at) },
  }
}
/** The same, for the app's own Settings (src/shared/BackupPanel.tsx). `detail` says what a file holds. */
export function backupSourceOf<F extends { exportedAt: string }>(b: DeviceBackup<F>, { app, title, detail, onRestored }: { app: string; title: string; detail: (f: F) => string; onRestored: () => void | Promise<void> }): BackupSource<F> {
  return {
    save: async (): Promise<SaveResult> => {
      const file = await b.build()
      if (!file) return 'empty'
      const r = await saveFile(`${app}-backup-${dayStamp()}.json`, JSON.stringify(file), `${title} backup`)
      if (r !== 'cancelled') b.mark(file.exportedAt)
      return r
    },
    read: (text) => {
      let raw: unknown = null
      try { raw = JSON.parse(text) } catch { /* not a backup */ }
      const r = b.check(raw)
      return r.ok ? { ok: true, value: r.value, from: r.value.exportedAt, detail: detail(r.value) } : r
    },
    restore: async (f) => { await b.put(f); await onRestored(); return { ok: true } },
    last: b.last,
  }
}
