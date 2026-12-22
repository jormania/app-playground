import { useEffect, useState } from 'react'
import type { BackupSource } from './backup'
import { dayName, panelText, type PanelLanguage } from './panelText'
import { readJson, writeJson } from './storage'
import styles from './panels.module.css'

const DAY = 86_400_000
export const DUE_AFTER_DAYS = 30
const SNOOZE_DAYS = 14

/**
 * Whether a month has gone by without a backup: since the last one, or, with none yet,
 * since there was first something to lose on this device.
 */
export function backupIsDue(app: string, last: string | null | undefined, now = Date.now()): boolean {
  const later = readJson<unknown>(`backup:later:${app}`, 0)
  if (typeof later === 'number' && now < later) return false
  const sinceKey = `backup:since:${app}`
  let since = readJson<unknown>(sinceKey, 0)
  if (typeof since !== 'number' || !since) writeJson(sinceKey, (since = now))
  const saved = last ? Date.parse(last) : NaN
  return now - (Number.isNaN(saved) ? (since as number) : saved) >= DUE_AFTER_DAYS * DAY
}

interface Props {
  /** Names the app's own reminder: "tempo". */
  app: string
  source: Pick<BackupSource<unknown>, 'last' | 'save'>
  /** Whether there is anything here worth a backup yet. */
  worth: boolean
  /** The app's own rule, where it has a better one than a month (KeyPath counts days played). */
  due?: boolean
  /** As in BackupPanel: "your season, record and streak". */
  what: string
  language?: PanelLanguage
}

/** One quiet line on an app's front screen, once in a while: save a backup in one tap, or put it off a fortnight. */
export function BackupReminder({ app, source, worth, due, what, language = 'en' }: Props) {
  const t = panelText(language)
  const [last, setLast] = useState<string | null | undefined>(undefined)
  const [state, setState] = useState<'ask' | 'saved' | 'failed' | 'away'>('ask')
  useEffect(() => {
    let here = true
    void Promise.resolve(source.last()).then((l) => { if (here) setLast(l ?? null) }).catch(() => {})
    return () => { here = false }
    // Read once, as in BackupPanel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [ruled] = useState(() => { const later = readJson<unknown>(`backup:later:${app}`, 0); return !(typeof later === 'number' && Date.now() < later) })
  if (last === undefined || state === 'away' || !worth) return null
  const show = due === undefined ? state !== 'ask' || backupIsDue(app, last) : (due && ruled) || state !== 'ask'
  if (!show) return null

  async function save() {
    try {
      const r = await source.save()
      if (r === 'cancelled') return
      setState(r === 'empty' ? 'away' : 'saved')
    } catch {
      setState('failed')
    }
  }
  if (state === 'saved') return <p className={styles.reminder} role="status">{t.backupThanks}</p>
  return (
    <p className={styles.reminder} role="note">
      {state === 'failed' ? t.saveFailed : last && !Number.isNaN(Date.parse(last)) ? t.backupAgain(dayName(last, language)) : t.backupFirst(what)}{' '}
      <button type="button" className={styles.inline} onClick={() => void save()}>{t.save}</button>
      <button type="button" className={styles.inline} onClick={() => { writeJson(`backup:later:${app}`, Date.now() + SNOOZE_DAYS * DAY); setState('away') }}>{t.notNow}</button>
    </p>
  )
}
