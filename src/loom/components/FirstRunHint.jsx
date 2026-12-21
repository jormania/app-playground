import { useState } from 'react'
import { useLexicon } from '../lib/lexiconContext.jsx'
import styles from './FirstRunHint.module.css'

// Four lines on how Loom is handled, shown until dismissed once (per device).
// The gestures are the app's main verbs and nothing on a row spells them out,
// so a first visit gets them here rather than only in the guide.
const KEY = 'loom_hint_seen'

function seen() {
  try { return localStorage.getItem(KEY) === '1' } catch { return true }
}

export default function FirstRunHint() {
  const { t } = useLexicon()
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  const close = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* private mode: it just shows again */ }
    setOpen(false)
  }
  return (
    <aside className={styles.card} aria-label="How Loom works">
      <p className={styles.title}>How Loom works</p>
      <ul className={styles.list}>
        <li><b>Tap</b> a {t('thread')} to edit it, give it a day or {t('skein')}, or delete it.</li>
        <li><b>Swipe right</b> to mark it done, <b>left</b> to delete. Undo is always offered.</li>
        <li><b>Drag ⠿</b> to rank. The top of each list is the most urgent, shown by its colour.</li>
        <li><b>{t('planWeek')}</b>, at the top, walks you through the week in a few minutes.</li>
      </ul>
      <div className={styles.actions}>
        <a className={styles.link} href="/loom-guide.html" target="_blank" rel="noopener">Read the guide</a>
        <button type="button" className={styles.ok} onClick={close}>Got it</button>
      </div>
    </aside>
  )
}
