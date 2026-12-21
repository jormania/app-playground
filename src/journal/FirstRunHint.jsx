import { useState } from 'react'

// Four lines on how the journal is used, shown once per device until "Got it". The
// search operators and the chips are its quiet power, and nothing on screen names them.
const KEY = 'jod_hint_seen'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }

export default function FirstRunHint() {
  const [open, setOpen] = useState(() => !seen())
  if (!open) return null
  function close() {
    try { localStorage.setItem(KEY, '1') } catch { /* private mode: shows again next time */ }
    setOpen(false)
  }
  return (
    <aside className="hint-card" aria-label="How the journal works">
      <p className="hint-title">How the journal works</p>
      <ul>
        <li><b>+ Today</b> writes today’s delight, or opens it if it’s written. One a day.</li>
        <li><b>Tap a tag or a person</b> on a delight to follow that thread through the journal.</li>
        <li><b>Search</b> takes words, <code>#tag</code>, <code>@person</code>, <code>"a phrase"</code> and <code>year:2025</code>.</li>
        <li>On an open delight, <b>swipe</b> left or right for the next or previous one.</li>
      </ul>
      <div className="hint-actions">
        <a href="/journal-of-delights-guide.html" target="_blank" rel="noopener">Read the guide</a>
        <button type="button" onClick={close}>Got it</button>
      </div>
    </aside>
  )
}
