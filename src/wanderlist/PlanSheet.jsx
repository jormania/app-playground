import { useState } from 'react'
import Modal from './Modal.jsx'
import { CalendarIcon } from './icons.jsx'

// The swipe-left target in the list: set when you'll go, without opening the full editor.
// Only the three planning fields — Planned Date, an optional start time, and Going — with
// the editor's own rules: a time or Going means nothing without a date, so clearing the
// date clears both (EntryEditor.jsx's submit() applies the same).
export default function PlanSheet({ entry, saving, onSave, onCancel }) {
  const [plannedDate, setPlannedDate] = useState(entry.plannedDate || '')
  const [plannedTime, setPlannedTime] = useState(entry.plannedTime || '')
  const [going, setGoing] = useState(Boolean(entry.going))

  function submit(ev) {
    ev.preventDefault()
    onSave({
      plannedDate: plannedDate || null,
      plannedTime: plannedDate ? (plannedTime || null) : null,
      going: plannedDate ? going : false,
    })
  }

  return (
    <Modal title="Plan it" onClose={onCancel}>
      <form onSubmit={submit}>
        <p className="plan-name">{entry.name || 'Untitled'}</p>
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
