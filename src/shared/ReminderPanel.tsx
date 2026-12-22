import { useReducer, useState, type ReactNode } from 'react'
import { capabilities, notificationPermission, requestPermission } from './notify/permission'
import { gatherDiagnostics } from './notify/diagnostics'
import { useDiagnosticsReveal } from './notify/useDiagnosticsReveal'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

export interface ReminderItem {
  id: string
  label: string
  hint?: string
  on: boolean
  /** Called with true only once notifications are allowed. Schedule or stop the wake here. */
  onChange: (on: boolean) => void | Promise<void>
}

interface Props {
  /** What comes and when, in a sentence. */
  what: string
  /** The first is the main switch; the rest show while it is on, unless `separate`. */
  items: ReminderItem[]
  /** Every switch stands on its own (Touch Grass's two). */
  separate?: boolean
  language?: PanelLanguage
  untitled?: boolean
  /** An example to send now, so you can see that it works. */
  sample?: { title: string; body: string }
  /** What seven quick taps on the last line show: why a reminder went quiet, without a laptop. */
  diagnostics?: { dbName: string; storeName?: string; keys: string[] }
  /** The app's own settings for them, such as the hour. Shown while the main switch is on. */
  children?: ReactNode
}

async function send({ title, body }: { title: string; body: string }): Promise<boolean> {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) await reg.showNotification(title, { body, tag: 'reminder-sample', icon: '/coneofcold-icon-192.png' })
    else new Notification(title, { body })
    return true
  } catch {
    return false
  }
}

/**
 * Reminders, the same in every app that has them: the switches, the question to the
 * browser, and plain words for the ways it can fail (blocked, not supported, only while
 * open). Each app keeps its own schedule and worker (NOTIFICATIONS.md).
 */
export function ReminderPanel({ what, items, separate = false, language = 'en', untitled = false, sample, diagnostics, children }: Props) {
  const t = panelText(language)
  const [note, setNote] = useState<string | null>(null)
  /** The browser's answer isn't state: this redraws once it has given one. */
  const [, asked] = useReducer((n: number) => n + 1, 0)
  const [busy, setBusy] = useState(false)
  const [diag, setDiag] = useState<string | null>(null)
  const caps = capabilities()
  const main = items[0].on
  const any = items.some((i) => i.on)
  const blocked = any && caps.notifications && notificationPermission() === 'denied'
  /** On by default, or carried to a new browser, which has not been asked yet: nothing would come. */
  const waiting = any && caps.notifications && notificationPermission() === 'default'

  async function allow() {
    setNote((await requestPermission()) === 'granted' ? null : t.remindBlocked)
    asked()
    // Switched on again, so the app registers its wake now that it may.
    if (notificationPermission() === 'granted') for (const i of items) if (i.on) await i.onChange(true)
  }

  const reveal = useDiagnosticsReveal(async () => {
    if (!diagnostics) return
    setDiag('…')
    // `ready` never settles where no worker is registered (vite dev), so don't wait for ever.
    const late = new Promise<string>((r) => setTimeout(() => r('No service worker answered.'), 3000))
    setDiag(await Promise.race([gatherDiagnostics(diagnostics).then((d) => JSON.stringify(d, null, 1)), late]).catch(String))
  })

  async function flip(item: ReminderItem, on: boolean) {
    setNote(null)
    setBusy(true)
    try {
      if (on && (await requestPermission()) !== 'granted') return setNote(t.remindBlocked)
      await item.onChange(on)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.panel} aria-label={t.remindTitle}>
      {!untitled && <h3 className={styles.title}>{t.remindTitle}</h3>}
      <p>{what}</p>
      {items.map((item, i) => (i === 0 || separate || main) && (
        <label key={item.id} className={styles.switch}>
          <span>{item.label}{item.hint && <small>{item.hint}</small>}</span>
          <input type="checkbox" role="switch" checked={item.on && !blocked} disabled={busy || !caps.notifications} onChange={(e) => void flip(item, e.target.checked)} />
        </label>
      ))}
      {main && children}
      {sample && any && !blocked && !waiting && (
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => void send(sample).then((ok) => setNote(ok ? t.remindSent : t.remindNotSent))}>{t.remindSample}</button>
        </div>
      )}
      {waiting && <p>{t.remindWaiting} <button type="button" className={styles.inline} onClick={() => void allow()}>{t.remindAllow}</button></p>}
      <p role="status" data-tone={blocked || note === t.remindBlocked ? 'bad' : undefined}>{blocked ? t.remindBlocked : note}</p>
      <p className={styles.quiet} onClick={diagnostics ? reveal : undefined}>
        {!caps.notifications ? t.remindUnsupported : !caps.periodicSync ? t.remindOpenOnly : t.remindHow}
      </p>
      {diag && <pre className={styles.diag}>{diag}</pre>}
    </section>
  )
}
