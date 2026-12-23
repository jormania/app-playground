import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BackupNote, type BackupSource, type ReadBackup } from './backup'
import { dayName, panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

interface Props<T> {
  source: BackupSource<T>
  /** What lives only on this device, to finish "Kept only on this device: …": "your season, record and streak". */
  what: string
  /** Said in place of "Kept only on this device: …", where that isn't so (The Long Listen's copy in Notion). */
  intro?: string
  /** What the file never carries, to finish "Not in it: …": "your API key". */
  without?: string
  language?: PanelLanguage
  /** Held while the app is busy with the same data. */
  disabled?: boolean
  /** The app draws its own heading, with the same word, because its sections all have one. */
  untitled?: boolean
  /** Anything of the app's own to say or do under the buttons. */
  children?: ReactNode
  /** What is in the chosen file, to pick from before it is put back (the Cabinet's backup of every app). */
  choose?: (value: T, onChange: (value: T) => void) => ReactNode
  canRestore?: (value: T) => boolean
}

/**
 * Backup, the same in every app that keeps data on the device: what is kept, when it
 * was last saved, Save a backup, Restore a backup, and one question before anything
 * is changed. What goes in the file is the app's (`source`); the words, the order
 * and the look are this panel's.
 */
export function BackupPanel<T>({ source, what, intro, without, language = 'en', disabled = false, untitled = false, children, choose, canRestore }: Props<T>) {
  const t = panelText(language)
  const [last, setLast] = useState<string | null | undefined>(undefined)
  const [note, setNote] = useState<string | null>(null)
  const [waiting, setWaiting] = useState<Extract<ReadBackup<T>, { ok: true }> | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const here = useRef(true)

  useEffect(() => {
    here.current = true
    void Promise.resolve(source.last()).then((l) => { if (here.current) setLast(l ?? null) })
    return () => { here.current = false }
    // Read once: the source is rebuilt on each render in some apps, and saving re-reads it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function save() {
    setNote(null)
    try {
      const r = await source.save()
      if (r !== 'cancelled') setNote(t[r])
      setLast((await source.last()) ?? null)
    } catch (e) {
      // A source with something particular to say says it; anything else is only "try again".
      setNote(e instanceof BackupNote ? e.message : t.saveFailed)
    }
  }

  async function read(file: File) {
    setNote(null)
    try {
      const r = await source.read(await file.text())
      if (r.ok) setWaiting(r)
      else setNote(r.error)
    } catch {
      setNote(t.unreadable)
    }
  }

  async function restore() {
    if (!waiting || busy) return
    setBusy(true)
    try {
      const r = await source.restore(waiting.value)
      if (!here.current) return
      setNote(r.ok ? (r.message ?? t.restored) : r.error)
    } catch {
      setNote(t.restoreFailed)
    }
    setWaiting(null)
    setBusy(false)
  }

  const day = (iso: string | null | undefined) => (iso && !Number.isNaN(Date.parse(iso)) ? dayName(iso, language) : null)
  const from = day(waiting?.from)
  const saved = day(last)
  return (
    <section className={styles.panel} aria-label={t.backupTitle}>
      {!untitled && <h3 className={styles.title}>{t.backupTitle}</h3>}
      <p>{intro ?? t.intro(what)}{without && ` ${t.without(without)}`}</p>
      {waiting ? (
        <div role="alertdialog" aria-label={source.adds ? t.addAsk(from) : t.replaceAsk(from)} style={{ display: 'grid', gap: 12 }}>
          <p><strong>{source.adds ? t.addAsk(from) : t.replaceAsk(from)}</strong>{waiting.detail && ` ${waiting.detail}`}</p>
          {choose?.(waiting.value, (value) => setWaiting({ ...waiting, value }))}
          <div className={styles.actions}>
            <button type="button" className={`${styles.button} ${styles.main}`} disabled={busy || canRestore?.(waiting.value) === false} onClick={() => void restore()}>
              {busy ? t.restoring : source.adds ? t.add : t.replace}
            </button>
            <button type="button" className={styles.button} disabled={busy} onClick={() => setWaiting(null)}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={`${styles.button} ${styles.main}`} disabled={disabled} onClick={() => void save()}>{t.save}</button>
          <button type="button" className={styles.button} disabled={disabled} onClick={() => input.current?.click()}>{t.restore}</button>
        </div>
      )}
      <input
        ref={input} type="file" accept=".json,application/json" hidden aria-label={t.restore}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so the same file can be chosen again
          if (file) void read(file)
        }}
      />
      <p className={styles.quiet} role="status">{note ?? (last === undefined ? '' : saved ? t.last(saved) : t.never)}</p>
      {children}
    </section>
  )
}
