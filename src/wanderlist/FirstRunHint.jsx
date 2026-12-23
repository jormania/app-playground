import { useState } from 'react'
import { CheckIcon, MoreIcon } from './icons.jsx'

// How the list is handled, shown once per device until "Got it". The row's right-hand
// marks and the swipes carry most of the app's meaning and nothing on a card names them,
// so a first visit gets a key here rather than only in the guide.
const KEY = 'wanderlist_hint_seen'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }

export default function FirstRunHint({ swipe = true }) {
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  function close() {
    try { localStorage.setItem(KEY, '1') } catch { /* private mode: shows again next time */ }
    setOpen(false)
  }
  return (
    <aside className="hint-card ct-hint" aria-label="How Wanderlist works">
      <p className="ct-hint__title">How Wanderlist works</p>
      <ul>
        <li><b>Tap a card</b> to open it. The row of days stays at the top and shows where you are; tap a day to go to it.</li>
        {swipe && <li><b>Swipe right</b> to say you are going, or that you went, <b>left</b> to plan a date. Undo is always offered.</li>}
        <li>
          A circle at the left is something you planned. Tap it to fill it when you are going; the
          {' '}<span className="hint-ico"><CheckIcon /></span> at the right says you have been.
        </li>
        <li><span className="hint-ico"><MoreIcon /></span> holds the map, stats, theme, the guide and settings, and the names at the foot lead to Radar-B and Marquee.</li>
      </ul>
      <div className="ct-hint__acts">
        <button type="button" className="ct-do" onClick={close}>Got it</button>
        <a href="/wanderlist-guide.html" target="_blank" rel="noopener">Read the guide</a>
      </div>
    </aside>
  )
}
