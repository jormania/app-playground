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
    <section className="ct-hint" aria-labelledby="marquee-hint-title">
      <p id="marquee-hint-title" className="ct-hint__title">How it works</p>
      <ul>
        <li><strong>Check</strong> reads every active venue’s own page and lists what’s on, by day.</li>
        <li>The row of days stays at the top and shows where you are; tap a day to go to it. The funnel narrows by venue, hall, evening or what is on sale.</li>
        {swipe && <li>Tap a show for its page. Swipe it right (or tap +) to keep a night in Wanderlist, left to hide it.</li>}
        <li><strong>Venues</strong> is where you add, pause or test the places Marquee reads.</li>
      </ul>
      <div className="ct-hint__acts">
        <button type="button" className="ct-do" onClick={close}>Got it</button>
        <a href="/marquee-guide.html" target="_blank" rel="noopener">Read the guide</a>
      </div>
    </section>
  )
}
