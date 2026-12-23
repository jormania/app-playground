import React from 'react'
import { DeveloperLink } from './DeveloperLink'
import { priceText } from '../lib/priceText'
import { hasReviewData } from '../lib/steamReviews'

export function CoverThumb({ game }) {
  return (
    <div className={`cd-thumb ${game.coverUrl ? '' : 'fallback-cover'}`}>
      {game.coverUrl && (
        <img src={game.coverUrl} alt="" loading="lazy"
          onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.classList.add('fallback-cover') }} />
      )}
    </div>
  )
}

// One game on one line or two. The title's button covers the whole row, so a tap
// anywhere opens the game's page; the developer's name sits above it.
export function GameRow({ game, onOpen, onPickDeveloper, note, className = '' }) {
  const facts = [
    game.year || null,
    game.rating ? `${game.rating}★` : null,
    game.lengthHours ? `${game.lengthHours}h` : null,
    hasReviewData(game) ? `Steam ${Math.round(game.steamReviewPercent)}%` : null,
    game.status === 'Backlog' ? priceText(game.price) : null,
    game.discountPercent > 0 ? `−${Math.round(game.discountPercent * 100)}%` : null
  ].filter(Boolean).join(' · ')
  return (
    <div className={`cd-row ${className}`}>
      <CoverThumb game={game} />
      <div className="cd-row-info">
        <button type="button" className="cd-row-title cd-game-title" onClick={() => onOpen(game)}>{game.title}</button>
        <span className="cd-row-meta">
          <span style={{ color: `var(--cd-status-${(game.status || 'Backlog').toLowerCase()})` }}>{game.status}</span>
          {facts && ` · ${facts}`}
        </span>
        {game.developer && onPickDeveloper && <DeveloperLink className="cd-row-dev" name={game.developer} onPick={onPickDeveloper} />}
        {note && <span className="cd-row-meta">{note}</span>}
      </div>
    </div>
  )
}
