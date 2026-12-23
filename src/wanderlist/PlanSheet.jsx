import { useState } from 'react'
import Modal from './Modal.jsx'
import { CalendarIcon } from './icons.jsx'
import { formatMedium, isPlannedPast, keyToDate, todayKey } from './dates.js'
import { isStillOn } from './byDay.js'

/** Days to go instead, one tap each: tomorrow, the weekend, and the last day it is open. */
export function newDays(entry, today = todayKey()) {
  const after = (n) => { const d = keyToDate(today); d.setDate(d.getDate() + n); return todayKey(d) }
  const week = Array.from({ length: 7 }, (_, i) => after(i + 1))
  const weekend = week.filter((k) => [0, 6].includes(keyToDate(k).getDay()))
  return [...new Set([week[0], ...weekend, entry.dateExpiring])].filter((k) => k && k <= entry.dateExpiring).sort()
    .map((k) => ({ day: k, label: k === week[0] ? 'Tomorrow' : k === entry.dateExpiring ? `Last day, ${formatMedium(k, today)}` : `${keyToDate(k).toLocaleDateString('en-GB', { weekday: 'long' })}` }))
}


// The swipe-left target in the list: set when you'll go, without opening the full editor.
// Only the three planning fields — Planned Date, an optional start time, and Going — with
// the editor's own rules: a time or Going means nothing without a date, so clearing the
// date clears both (EntryEditor.jsx's submit() applies the same).
export default function PlanSheet({ entry, saving, onSave, onCancel }) {
  const [plannedDate, setPlannedDate] = useState(entry.plannedDate || '')
  const [plannedTime, setPlannedTime] = useState(entry.plannedTime || '')
  const slipped = isStillOn(entry, todayKey())
  // Having meant to go on the day that passed says nothing about the next one, unless it is paid for. Something
  // paid for before it had a date is something you are going to.
  const [going, setGoing] = useState(entry.plannedDate ? Boolean(entry.going) && (!isPlannedPast(entry) || entry.paid > 0) : entry.paid > 0)

  function submit(ev) {
    ev.preventDefault()
    if (entry.attended) return onSave({ plannedDate: plannedDate || null, plannedTime: plannedDate === entry.plannedDate ? entry.plannedTime || null : null })
    onSave({
      plannedDate: plannedDate || null,
      plannedTime: plannedDate ? (plannedTime || null) : null,
      going: plannedDate ? going : false,
    })
  }

  // You have been: the day is all there is to say, and it isn't one to come.
  if (entry.attended) {
    const today = todayKey(), before = keyToDate(today)
    before.setDate(before.getDate() - 1)
    return (
      <Modal title="When you went" onClose={onCancel}>
        <form onSubmit={submit}>
          <p className="plan-name">{entry.name || 'Untitled'}</p>
          <div className="new-days" role="group" aria-label="The day you went">
            {[['Today', today], ['Yesterday', todayKey(before)]].map(([label, day]) => (
              <button key={day} type="button" className="ct-chip" aria-pressed={plannedDate === day} onClick={() => setPlannedDate(day)}>{label}</button>
            ))}
          </div>
          <div className="field">
            <label htmlFor="p-when"><CalendarIcon /> The day</label>
            <input id="p-when" type="date" max={today} value={plannedDate} onChange={e => setPlannedDate(e.target.value)} />
          </div>
          <div className="btn-row">
            <button type="submit" className="btn primary" disabled={saving}>Save</button>
            <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          </div>
        </form>
      </Modal>
    )
  }

  return (
    <Modal title="Plan it" onClose={onCancel}>
      <form onSubmit={submit}>
        <p className="plan-name">{entry.name || 'Untitled'}</p>
        {slipped && (
          <div className="new-days" role="group" aria-label="A new date">
            {newDays(entry).map(({ day, label }) => (
              <button key={day} type="button" className="ct-chip" aria-pressed={plannedDate === day} onClick={() => setPlannedDate(day)}>{label}</button>
            ))}
          </div>
        )}
        <div className={`field-grid${plannedDate ? ' has-time' : ''}`}>
          <div className="field">
            <label htmlFor="p-when"><CalendarIcon /> Planned <span className="opt">— when you'll go</span></label>
            <input id="p-when" type="date" value={plannedDate}
              onChange={e => { const v = e.target.value; setPlannedDate(v); if (!v) { setPlannedTime(''); setGoing(false) } }} />
            {plannedDate && (
              <label className="check-row">
                <input type="checkbox" className="ct-switch" checked={going} onChange={e => setGoing(e.target.checked)} />
                <span>I've decided I'm going</span>
              </label>
            )}
          </div>
          {plannedDate && (
            <div className="field time-field">
              <label htmlFor="p-time">Time <span className="opt">— optional</span></label>
              <input id="p-time" type="time" value={plannedTime} onChange={e => setPlannedTime(e.target.value)} />
            </div>
          )}
        </div>
        <div className="btn-row">
          <button type="submit" className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save plan'}</button>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Modal>
  )
}
