import { BackupReminder } from '../shared/BackupReminder'
import { useState } from 'react'
import { TierSigil, tierMeta, formatWalk } from './tiers.jsx'
import { collectionSummary } from './backup.js'

function fmtDay(ts) {
  const d = new Date(ts)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString([], sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}
function fmtHours(min) {
  if (min < 60) return `${Math.round(min)} minutes`
  const h = Math.floor(min / 60), m = Math.round(min % 60)
  return m ? `${h}h ${m}m` : `${h} hours`
}

// The Reliquary's ledger: every kept find, newest first, on the card's back.
// Tapping one turns the card over to read it (RelicPanel, in App).
export default function ReliquaryPanel({ history, backup, onOpen, onClearLast, onClearAll, onClose }) {
  const [manage, setManage] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const { count, minutes, first } = collectionSummary(history)

  return (
    <div className="tg-back-panel">
      <div className="tg-back-scroll">
        {count === 0 ? (
          <div className="tg-empty">
            <p className="tg-empty-lead">Nothing kept yet.</p>
            <p className="tg-set-note">Every walk leaves one find behind. They gather here, newest first, for as long as this browser keeps them.</p>
          </div>
        ) : (
          <>
            <p className="tg-ledger-sum">
              {count} {count === 1 ? 'find' : 'finds'} · {fmtHours(minutes)} outside{first ? ` · since ${fmtDay(first)}` : ''}
            </p>
            <ol className="tg-ledger">
              {history.map((w, i) => (
                <li key={`${w.ts}-${i}`}>
                  <button type="button" className="tg-ledger-row" onClick={() => onOpen(i)}>
                    <TierSigil tier={w.tier} on="back" className="tg-ledger-sigil" />
                    <span className="tg-ledger-text">
                      <span className="tg-ledger-name">{w.discovery.name}</span>
                      <span className="tg-ledger-meta">
                        {fmtDay(w.ts)} · {fmtTime(w.ts)} · {formatWalk(w.durationMinutes)}
                        <span className="tg-visually-hidden"> · {tierMeta(w.tier).label}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>

            <BackupReminder app="touch-grass" source={backup} worth={count > 2} what="your finds and saved mixes" />
            <div className="tg-manage">
              <button type="button" className="tg-link" aria-expanded={manage} onClick={() => { setManage(m => !m); setConfirm(null) }}>
                {manage ? 'Done managing' : 'Manage the collection'}
              </button>
              {manage && (
                <div className="tg-btn-row">
                  {confirm === 'last' ? (
                    <>
                      <span className="tg-confirm-q">Remove “{history[0].discovery.name}”?</span>
                      <button type="button" className="tg-btn tg-btn-danger" onClick={() => { onClearLast(); setConfirm(null) }}>Remove</button>
                      <button type="button" className="tg-btn" onClick={() => setConfirm(null)}>Keep</button>
                    </>
                  ) : confirm === 'all' ? (
                    <>
                      <span className="tg-confirm-q">Remove all {count} finds? This can’t be undone without a backup.</span>
                      <button type="button" className="tg-btn tg-btn-danger" onClick={() => { onClearAll(); setConfirm(null); setManage(false) }}>Remove all</button>
                      <button type="button" className="tg-btn" onClick={() => setConfirm(null)}>Keep them</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="tg-btn" onClick={() => setConfirm('last')}>Remove the newest</button>
                      <button type="button" className="tg-btn" onClick={() => setConfirm('all')}>Remove all…</button>
                    </>
                  )}
                </div>
              )}
              {manage && <p className="tg-set-note">Backups are made in the Keeper, under “Your collection”.</p>}
            </div>
          </>
        )}
      </div>
      <div className="tg-back-foot">
        <button type="button" className="tg-btn tg-btn-primary" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
