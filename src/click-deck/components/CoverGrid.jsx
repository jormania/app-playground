import React from 'react'
import { DecadeCard, DecadeJump, decadesIn } from './DecadeCard'

// The Collection as a wall of covers, the title under each: a hover overlay
// says nothing on a phone.
export function CoverGrid({ games, onOpen, byYear = false }) {
  const { decades, openers } = decadesIn(games, byYear)
  return (
    <>
    <DecadeJump decades={decades} />
    <div className="cd-cover-grid">
      {games.map(g => (
        <React.Fragment key={g.id}>
        {openers.has(g.id) && <DecadeCard {...openers.get(g.id)} />}
        <button type="button" className="cd-cover-item" onClick={() => onOpen(g)}>
          <span className={`cd-cover-art ${g.coverUrl ? '' : 'fallback-cover'}`}>
            {g.coverUrl && (
              <img src={g.coverUrl} alt="" loading="lazy"
                onError={(e) => { e.target.style.display = 'none'; e.target.parentElement.classList.add('fallback-cover') }} />
            )}
          </span>
          <span className="cd-game-title cd-cover-title">{g.title}</span>
          <span className="cd-row-meta">
            <span style={{ color: `var(--cd-status-${(g.status || 'Backlog').toLowerCase()})` }}>{g.status}</span>
            {[g.year, g.rating ? `${g.rating}★` : null].filter(Boolean).map(t => ` · ${t}`)}
          </span>
        </button>
        </React.Fragment>
      ))}
    </div>
    </>
  )
}
