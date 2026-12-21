import { useState } from 'react'

const KEY = 'marquee_hint_seen'

function seen() {
  try { return localStorage.getItem(KEY) === '1' } catch { return true }
}

/** A one-time card on a first visit: what Check venues does, how the filters
 *  narrow, and the two swipes. "Got it" puts it away for good on this device. */
export default function FirstRunHint({ swipe = true }) {
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  const close = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* private mode: it just comes back */ }
    setOpen(false)
  }
  return (
    <section className="hint" aria-labelledby="marquee-hint-title">
      <p id="marquee-hint-title" className="hint__title">How it works</p>
      <ul className="hint__list">
        <li><strong>Check venues</strong> reads every active venue’s own page and lists what’s on, by day.</li>
        <li>The rows under the tabs narrow it: type, then venue, then hall. <strong>Show</strong> picks a state, such as on sale or kept.</li>
        {swipe && <li>Swipe a production right to keep a night in Wanderlist, left to ignore it.</li>}
        <li><strong>Venues</strong> is where you add, pause or test the places Marquee reads.</li>
      </ul>
      <div className="hint__actions">
        <button type="button" className="hint__ok" onClick={close}>Got it</button>
        <a className="hint__guide" href="/marquee-guide.html" target="_blank" rel="noopener">Read the guide</a>
      </div>
    </section>
  )
}
