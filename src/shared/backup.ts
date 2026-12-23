import { shareFile } from './share'
import { readJson, writeJson } from './storage'

/**
 * A backup for an app that keeps its data in localStorage and nowhere else: one
 * JSON file, saved through the share sheet (Drive is two taps away on Android) or
 * as a download, and read back to put the app as it was.
 *
 * Values are carried as the strings localStorage holds, so an app needs no
 * serialiser and nothing is lost in translation. **`includes` is an allowlist, and
 * it decides both ways**: a key it leaves out (an API key, a Notion token, this
 * phone's own notification switch) is never written to the file, and is left alone
 * when a backup is put back.
 *
 * `source()` hands it to BackupPanel.tsx, which every app with a backup shows. Touch
 * Grass, Mat Days, InFlow, KeyPath and The Long Listen build their own files (theirs
 * merge, or live in IndexedDB) and give the panel a `BackupSource` of their own.
 */
export interface BackupOptions {
  /** Names the file, and is checked on the way back: "law-of-the-day". */
  app: string
  /** As a person reads it: "Law of the Day". */
  title: string
  includes: (key: string) => boolean
  /** Whether the values can be used, parsed where they are JSON. A file that fails is refused whole. */
  check?: (values: Record<string, unknown>) => boolean
}

export interface BackupFile {
  app: string
  version: 1
  exportedAt: string
  data: Record<string, string>
}

export type ParsedBackup = { ok: true; file: BackupFile } | { ok: false; error: string }
export type SaveResult = 'shared' | 'downloaded' | 'cancelled' | 'empty'

export type ReadBackup<T> =
  /** `from`: when it was saved (ISO). `detail`: a sentence more for the question, such as what else will happen. */
  | { ok: true; value: T; from: string | null; detail?: string }
  | { ok: false; error: string }
export type RestoredBackup = { ok: true; message?: string } | { ok: false; error: string }

/** What BackupPanel asks of an app. */
export interface BackupSource<T = unknown> {
  save: () => Promise<SaveResult>
  /** Check a chosen file before the question is asked, so one that would be refused never gets that far. */
  read: (text: string) => ReadBackup<T> | Promise<ReadBackup<T>>
  restore: (value: T) => RestoredBackup | Promise<RestoredBackup>
  /** When one was last saved on this device (ISO); null or undefined for never. */
  last: () => string | null | undefined | Promise<string | null | undefined>
  /** Restoring adds to what is here instead of replacing it. */
  adds?: boolean
}

/** Thrown by `save` with a sentence for the person; the panel shows it as it is. */
export class BackupNote extends Error {}

/** Share a file where the phone can, download it where it can't. */
export async function saveFile(name: string, json: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const r = await shareFile(new File([json], name, { type: 'application/json' }), title)
  if (r.shared) return 'shared'
  if (r.cancelled) return 'cancelled'
  downloadFile(name, json)
  return 'downloaded'
}

/** Straight to the downloads, with no share sheet. */
export function downloadFile(name: string, json: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Today where the person is, for a file name. */
export function dayStamp(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const parsed = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return raw // a plain string, which some apps store as is
  }
}

export function createBackup({ app, title, includes, check }: BackupOptions) {
  /** Outside every app's own prefix, so it never travels in a backup. */
  const lastKey = `backup:last:${app}`

  function collect(): Record<string, string> {
    const data: Record<string, string> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      const value = key === null ? null : localStorage.getItem(key)
      if (key !== null && value !== null && includes(key)) data[key] = value
    }
    return data
  }

  function build(now = new Date()): BackupFile {
    return { app, version: 1, exportedAt: now.toISOString(), data: collect() }
  }

  function parse(text: string): ParsedBackup {
    const file = parsed(text) as Partial<BackupFile> | null
    if (!file || typeof file !== 'object' || file.app !== app || !file.data || typeof file.data !== 'object') {
      return { ok: false, error: `That file isn’t a ${title} backup.` }
    }
    if (file.version !== 1) return { ok: false, error: `That backup was made by a newer ${title}. Reload the app, then try again.` }
    // Only what this app would have written itself; anything else in the file is dropped.
    const data = Object.fromEntries(Object.entries(file.data).filter(([key, value]) => includes(key) && typeof value === 'string'))
    const values = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, parsed(value)]))
    if (Object.keys(data).length === 0 || Number.isNaN(Date.parse(file.exportedAt ?? '')) || (check && !check(values))) {
      return { ok: false, error: 'That backup is damaged, so nothing was changed.' }
    }
    return { ok: true, file: { app, version: 1, exportedAt: file.exportedAt!, data } }
  }

  /** Put a backup in place of what is here. If it doesn't fit, everything goes back as it was and this says false. */
  function restore(file: BackupFile): boolean {
    const before = collect()
    const put = (data: Record<string, string>) => {
      for (const key of Object.keys(collect())) localStorage.removeItem(key)
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
    }
    try {
      put(file.data)
      return true
    } catch {
      put(before)
      return false
    }
  }

  /** When this app was last backed up, said by whoever saved the file. */
  const mark = (at: string) => { writeJson(lastKey, at) }

  async function save(): Promise<SaveResult> {
    const file = build()
    if (Object.keys(file.data).length === 0) return 'empty'
    const r = await saveFile(`${app}-backup-${dayStamp()}.json`, JSON.stringify(file, null, 2), `${title} backup`)
    if (r !== 'cancelled') mark(file.exportedAt)
    return r
  }

  /**
   * For BackupPanel. After a restore the page reloads: every screen reads its state
   * from localStorage as it opens, so that picks it all up at once.
   */
  function source(reload: () => void = () => window.location.reload()): BackupSource<BackupFile> {
    return {
      save,
      read: (text) => {
        const r = parse(text)
        return r.ok ? { ok: true, value: r.file, from: r.file.exportedAt } : r
      },
      restore: (file) => {
        if (!restore(file)) return { ok: false, error: 'That backup didn’t fit on this device, so nothing was changed.' }
        reload()
        return { ok: true }
      },
      last: () => readJson<string | null>(lastKey, null),
    }
  }

  return { build, parse, restore, save, source, mark, last: () => readJson<string | null>(lastKey, null) }
}

export type Backup = ReturnType<typeof createBackup>
