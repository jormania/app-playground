import { useState } from 'react'
import { CheckIcon, CalendarIcon, TicketIcon, ExternalIcon, MoreIcon } from './icons.jsx'

// How the list is handled, shown once per device until "Got it". The row's right-hand
// icons and the swipes carry most of the app's actions and nothing on a card names them,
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
    <aside className="hint-card" aria-label="How Wanderlist works">
      <p className="hint-title">How Wanderlist works</p>
      <ul>
        <li><b>Tap a card</b> to open it. Tap a tag or a place to see everything that shares it.</li>
        {swipe && <li><b>Swipe right</b> to mark it attended, <b>left</b> to plan a date. Undo is always offered.</li>}
        <li>
          The icons on the right: <span className="hint-ico"><CheckIcon /></span> attended,{' '}
          <span className="hint-ico"><CalendarIcon /></span> going (hollow while still deciding),{' '}
          <span className="hint-ico"><TicketIcon /></span> tickets, <span className="hint-ico"><ExternalIcon /></span> link.
        </li>
        <li><span className="hint-ico"><MoreIcon /></span> holds the map, stats, theme, the guide and settings.</li>
      </ul>
      <div className="hint-actions">
        <a href="/wanderlist-guide.html" target="_blank" rel="noopener">Read the guide</a>
        <button type="button" onClick={close}>Got it</button>
      </div>
    </aside>
  )
}
