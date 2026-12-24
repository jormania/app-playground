import React, { useEffect, useMemo, useRef } from 'react'
import { GameCard } from './GameCard'
import { GameRow } from './GameRow'
import { expectationsFor } from '../lib/expectations'
import { similarGames, moreByDeveloper } from '../lib/similarGames'

// A game's own page: its card with the whole cover, the facts the card has no
// room for, and where to go from here. App keeps the list underneath, so going
// back lands where you left it.
export function GamePage({ game, games, onBack, onOpen, onEdit, onUpdateStatus, onTogglePlayNext, onSetReason, onPickDeveloper, onPickTag }) {
  const backRef = useRef(null)
  useEffect(() => { backRef.current?.focus({ preventScroll: true }) }, [game.id])

  const similar = useMemo(() => similarGames(game, games), [game, games])
  const more = useMemo(() => moreByDeveloper(game, games), [game, games])

  const expectations = useMemo(() => expectationsFor(game, games), [game, games])

  const day = (date) => new Date(`${date.slice(0, 10)}T00:00`).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })
  const facts = [
    game.year ? ['RELEASED', game.releaseDate || String(game.year)] : null,
    game.completedAt ? ['COMPLETED', day(game.completedAt)] : null,
    game.status === 'Abandoned' && game.abandonedAt ? ['ABANDONED', day(game.abandonedAt)] : null,
    game.discountPercent > 0 && game.initialPrice ? ['ON SALE', `−${Math.round(game.discountPercent * 100)}%, was $${game.initialPrice.toFixed(2)}`] : null
  ].filter(Boolean)

  return (
    <article className="cd-game-page cd-view-transition" aria-label={game.title}>
      <button ref={backRef} type="button" className="cd-btn-icon cd-page-back" onClick={onBack}>← BACK</button>
      <GameCard game={game} onEdit={onEdit} onUpdateStatus={onUpdateStatus} onTogglePlayNext={onTogglePlayNext} onSetReason={onSetReason}
        onPickDeveloper={onPickDeveloper} onPickTag={onPickTag} />
      {expectations.length > 0 && (
        <div className="cd-panel cd-heads-up" role="note">
          {expectations.map(({ isWarning, text }) => <p key={text}>{isWarning ? '⚠' : '✦'} {text}</p>)}
        </div>
      )}
      {(facts.length > 0 || game.appId) && (
        <div className="cd-panel cd-page-facts">
          <dl>
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {game.appId && (
            <a className="cd-page-steam" href={`https://store.steampowered.com/app/${game.appId}`} target="_blank" rel="noopener noreferrer">[OPEN ON STEAM]</a>
          )}
        </div>
      )}
      {more.length > 0 && (
        <section className="cd-panel cd-section">
          <h3>MORE BY {game.developer}</h3>
          <div className="cd-rows">{more.map(g => <GameRow key={g.id} game={g} onOpen={onOpen} />)}</div>
        </section>
      )}
      {similar.length > 0 && (
        <section className="cd-panel cd-section">
          <h3>SIMILAR GAMES</h3>
          <div className="cd-rows">
            {similar.map(({ game: g, shared }) => (
              <GameRow key={g.id} game={g} onOpen={onOpen} onPickDeveloper={onPickDeveloper} note={`Both: ${shared.slice(0, 3).join(', ')}`} />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}
