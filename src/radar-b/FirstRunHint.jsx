import { useState } from 'react'
import { useT } from './i18n.js'

const KEY = 'radar_b_hint_seen'

function seen() {
  try { return localStorage.getItem(KEY) === '1' } catch { return true }
}

/** A one-time card on a first visit: the four gestures the app never says out
 *  loud (tap, swipe, the lenses and funnel, tap-to-refresh). "Got it" puts it
 *  away for good on this device. */
export function FirstRunHint({ swipe = true }) {
  const t = useT()
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  const close = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* private mode: it just comes back */ }
    setOpen(false)
  }
  return (
    <section className="hintCard" aria-labelledby="radar-hint-title">
      <h2 id="radar-hint-title" className="hintTitle">{t('hint.title')}</h2>
      <ul className="hintList">
        <li>{t('hint.tap')}</li>
        {swipe && <li>{t('hint.swipe')}</li>}
        <li>{t('hint.lenses')}</li>
        <li>{t('hint.refresh')}</li>
      </ul>
      <div className="hintActions">
        <button type="button" className="chip chip--primary" onClick={close}>{t('hint.ok')}</button>
        <a className="hintGuide" href="/radar-b-guide.html" target="_blank" rel="noopener">{t('hint.guide')}</a>
      </div>
    </section>
  )
}
