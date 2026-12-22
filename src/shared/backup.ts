import { shareFile } from './share'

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
 * Law of the Day, Lexi5, Yoru and Daily Stoic use it. Touch Grass, Mat Days, InFlow,
 * KeyPath and The Long Listen have their own: theirs merge, or live in IndexedDB.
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

const parsed = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return raw // a plain string, which some apps store as is
  }
}

export function createBackup({ app, title, includes, check }: BackupOptions) {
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

  async function save(): Promise<SaveResult> {
    const file = build()
    if (Object.keys(file.data).length === 0) return 'empty'
    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const name = `${app}-backup-${day}.json`
    const json = JSON.stringify(file, null, 2)
    const r = await shareFile(new File([json], name, { type: 'application/json' }), `${title} backup`)
    if (r.shared) return 'shared'
    if (r.cancelled) return 'cancelled'
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'downloaded'
  }

  return { build, parse, restore, save }
}

export type Backup = ReturnType<typeof createBackup>
