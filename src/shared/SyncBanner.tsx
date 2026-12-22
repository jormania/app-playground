import { useState } from 'react'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

export interface StuckChange {
  id: string
  name: string
  why?: string
  /** What can be done with it. `ask` is a question put before anything is dropped. */
  actions: { label: string; ask?: string; onClick: () => void }[]
}

interface Props {
  offline: boolean
  /** What still works, or how old the page is: "Showing your last synced list." */
  offlineNote?: string
  /** Changes made here and not in Notion yet, the refused ones left out. */
  pending?: number
  syncing?: boolean
  /** The last try failed, with the reason if there is one. */
  failed?: boolean | string
  onRetry?: () => void
  /** Changes Notion refused, to settle one by one… */
  stuck?: StuckChange[]
  /** …or only counted here, and settled somewhere else. */
  stuckCount?: number
  onReview?: () => void
  /** Something wrong with the device's own storage. */
  warning?: string | null
  language?: PanelLanguage
}

function Stuck({ change, cancel }: { change: StuckChange; cancel: string }) {
  const [asking, setAsking] = useState<StuckChange['actions'][number] | null>(null)
  return (
    <li>
      <span>{change.name}{change.why && <small>{change.why}</small>}</span>
      {asking ? (
        <span role="alertdialog" aria-label={asking.ask}>
          <strong>{asking.ask}</strong>{' '}
          <button type="button" className={styles.inline} onClick={() => { setAsking(null); asking.onClick() }}>{asking.label}</button>
          <button type="button" className={styles.inline} onClick={() => setAsking(null)}>{cancel}</button>
        </span>
      ) : (
        <span>
          {change.actions.map((a) => <button key={a.label} type="button" className={styles.inline} onClick={() => (a.ask ? setAsking(a) : a.onClick())}>{a.label}</button>)}
        </span>
      )}
    </li>
  )
}

/**
 * No connection, changes waiting, or changes Notion refused: one line at the top, the same
 * in every app, and nothing at all when all is well. It only reports and passes taps on;
 * each app keeps its own queue.
 */
export function SyncBanner({ offline, offlineNote, pending = 0, syncing = false, failed = false, onRetry, stuck = [], stuckCount = stuck.length, onReview, warning, language = 'en' }: Props) {
  const t = panelText(language)
  const waits = !offline && pending > 0
  if (!offline && !waits && !stuckCount && !warning) return null
  return (
    <div className={styles.banner} role={warning || stuckCount ? 'alert' : 'status'} data-tone={warning || stuckCount ? 'bad' : undefined}>
      {warning && <p>{warning}</p>}
      {stuckCount > 0 && (
        <>
          <p>
            <strong>{t.syncStuck(stuckCount)}</strong> {t.syncStuckKept}{' '}
            {onReview && <button type="button" className={styles.inline} onClick={onReview}>{t.syncReview}</button>}
            {onRetry && !waits && <button type="button" className={styles.inline} disabled={syncing} onClick={onRetry}>{syncing ? t.syncing : t.syncRetry}</button>}
          </p>
          {stuck.length > 0 && <ul>{stuck.map((c) => <Stuck key={c.id} change={c} cancel={t.cancel} />)}</ul>}
        </>
      )}
      {offline ? (
        <p><strong>{t.offline}</strong> {offlineNote}{pending > 0 && ` ${t.syncLater(pending)}`}</p>
      ) : waits && (
        <p>
          {syncing ? t.syncingN(pending) : <><strong>{t.syncWaiting(pending)}</strong>{typeof failed === 'string' && failed && ` ${failed}`}</>}{' '}
          {!syncing && onRetry && <button type="button" className={styles.inline} onClick={onRetry}>{t.syncRetry}</button>}
        </p>
      )}
    </div>
  )
}
