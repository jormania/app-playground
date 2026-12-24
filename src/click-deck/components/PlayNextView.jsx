import React, { useState } from 'react'
import { isPlayNext } from '../lib/playNext'
import { expectationsFor } from '../lib/expectations'
import { hasReviewData } from '../lib/steamReviews'

// The shortlist on Now, one compact row per candidate so they can be weighed
// against each other. The Timeline's [PLAY NEXT] chip shows the same games as
// full cards, with every sort.
//
// A game that leaves the list from here keeps its row, dimmed, until the view
// is left. Closing the gap at once would slide the next game under the finger,
// and a repeated tap would remove that one too (the same incident as pinnedRef
// in App.jsx, 2026-12-20). The row that stays is also where UNDO lives.
export function PlayNextView({ games, isReady = true, onSet, onStart, onUndoStart, onEdit, onPick, onBrowse, onOpen }) {
  const [left, setLeft] = useState({}) // id -> the status it had on the list

  if (!isReady) {
    return (
      <div className="cd-panel">
        <h3>PLAY NEXT</h3>
        <p className="cd-text-muted">Your Notion database has no Play Next property yet. Add one named exactly “Play Next”, of type Checkbox, then reload.</p>
      </div>
    )
  }

  const list = games.filter(isPlayNext)
  const hours = list.reduce((sum, g) => sum + (g.lengthHours || 0), 0)
  const unknownLength = list.filter(g => !g.lengthHours).length
  const rows = games
    .filter(g => isPlayNext(g) || left[g.id])
    .sort((a, b) => (a.title || '').localeCompare(b.title || ''))

  const leave = (game, act) => {
    setLeft(prev => ({ ...prev, [game.id]: game.status }))
    act()
  }

  return (
    <div className="cd-panel">
      <div className="cd-pn-head">
        <h3>PLAY NEXT</h3>
        {list.length > 0 && (
          <span className="cd-pn-sum">
            {list.length} {list.length === 1 ? 'GAME' : 'GAMES'}
            {hours > 0 && ` · ${Math.round(hours * 10) / 10}H`}
            {unknownLength > 0 && ` · ${unknownLength} OF UNKNOWN LENGTH`}
          </span>
        )}
        {list.length > 1 && <button type="button" className="cd-btn-icon" onClick={onPick}>[PICK FOR ME]</button>}
      </div>

      {rows.length === 0 ? (
        <>
          <p className="cd-text-muted">Nothing shortlisted. Tap ADD TO PLAY NEXT on any game in the Collection to keep it close.</p>
          <button type="button" className="cd-btn-icon" onClick={onBrowse}>[BROWSE BACKLOG]</button>
        </>
      ) : (
        <ul className="cd-pn-list">
          {rows.map(game => {
            const on = isPlayNext(game)
            const was = left[game.id]
            return (
              <li key={game.id} className={`cd-pn-row ${on ? '' : 'is-off'}`}>
                <div className={`cd-pn-cover ${game.coverUrl ? '' : 'fallback-cover'}`}>
                  {game.coverUrl && (
                    <img src={game.coverUrl} alt="" loading="lazy"
                      onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.classList.add('fallback-cover') }} />
                  )}
                </div>
                <div className="cd-pn-info">
                  <button type="button" className="cd-pn-title" onClick={() => onOpen(game)}>{game.title}</button>
                  <span className="cd-pn-meta">
                    {[
                      game.lengthHours ? `${game.lengthHours}h` : null,
                      hasReviewData(game) ? `Steam ${Math.round(game.steamReviewPercent)}%` : null,
                      game.price != null ? (game.price === 0 ? 'free' : `$${game.price.toFixed(2)}`) : null,
                      game.discountPercent > 0 ? `−${Math.round(game.discountPercent * 100)}%` : null,
                      game.year || null,
                      on && game.status === 'Completed' ? 'replay' : null
                    ].filter(Boolean).join(' · ')}
                  </span>
                  <span className="cd-pn-meta">{(game.tags || []).join(', ')}</span>
                </div>
                {on && expectationsFor(game, games).map(({ isWarning, text }) => <p key={text} className="cd-pn-meta cd-pn-expect">{isWarning ? '⚠' : '✦'} {text}</p>)}
                <div className="cd-pn-actions">
                  {on ? (
                    <>
                      <button type="button" className="cd-btn-icon" onClick={() => leave(game, () => onStart(game))} aria-label={`Start playing ${game.title}`}>PLAY</button>
                      <button type="button" className="cd-btn-icon" onClick={() => onEdit(game)} aria-label={`Edit ${game.title}`}>[E]DIT</button>
                      <button type="button" className="cd-btn-icon" onClick={() => leave(game, () => onSet(game.id, false))} aria-label={`Remove ${game.title} from Play Next`}>[X]</button>
                    </>
                  ) : (
                    <>
                      <span className="cd-pn-off">{game.status === 'Playing' ? 'NOW PLAYING' : 'OFF THE LIST'}</span>
                      {game.status === was && (
                        <button type="button" className="cd-btn-icon" onClick={() => onSet(game.id, true)} aria-label={`Put ${game.title} back`}>UNDO</button>
                      )}
                      {/* Not for a replay: starting it already cleared the old rating and date. */}
                      {game.status === 'Playing' && was === 'Backlog' && (
                        <button type="button" className="cd-btn-icon" onClick={() => onUndoStart(game)} aria-label={`Put ${game.title} back`}>UNDO</button>
                      )}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <style>{`
        .cd-pn-head { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem 1rem; margin-bottom: 1rem; }
        .cd-pn-head h3 { margin: 0; }
        .cd-pn-head button { margin-left: auto; min-height: 2.5rem; padding: 0.3rem 0.7rem; font-size: 0.95rem; }
        .cd-pn-sum, .cd-pn-off { font-family: var(--cd-font-terminal); color: var(--cd-text-muted); }
        .cd-pn-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
        .cd-pn-row {
          display: flex; align-items: center; flex-wrap: wrap; gap: 0.6rem 0.8rem;
          padding: 0.6rem; border: 1px solid var(--cd-border-color); background: var(--cd-bg-dark);
        }
        .cd-pn-row.is-off .cd-pn-cover, .cd-pn-row.is-off .cd-pn-info { opacity: 0.5; }
        .cd-pn-cover { width: 120px; height: 56px; flex-shrink: 0; background: var(--cd-bg-steel); position: relative; }
        .cd-pn-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .cd-pn-cover.fallback-cover::before { font-size: 0.8rem; letter-spacing: 0; }
        .cd-pn-info { flex: 1 1 9rem; min-width: 0; display: flex; flex-direction: column; gap: 0.2rem; }
        .cd-pn-title { color: var(--cd-accent-cyan); font-weight: bold; background: none; border: none; box-shadow: none; padding: 0.3rem 0; font-size: 1rem; text-align: left; text-transform: none; }
        .cd-pn-title:hover { text-decoration: underline; box-shadow: none; }
        .cd-pn-meta { font-size: 0.85rem; color: var(--cd-text-muted); }
        .cd-pn-expect { color: var(--cd-accent-amber); order: 1; flex: 1 0 100%; margin: 0; padding-left: calc(120px + 0.8rem); box-sizing: border-box; }
        .cd-pn-actions { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
        .cd-pn-actions .cd-btn-icon { min-width: 2.5rem; min-height: 2.5rem; padding: 0.3rem 0.7rem; font-size: 0.95rem; }
        @media (max-width: 600px) {
          .cd-pn-actions { width: 100%; justify-content: flex-end; }
          .cd-pn-expect { order: 0; padding-left: 0; }
        }
      `}</style>
    </div>
  )
}
