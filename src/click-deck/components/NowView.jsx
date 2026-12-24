import React from 'react'
import { GameRow } from './GameRow'
import { PlayNextView } from './PlayNextView'
import { secondChances } from '../lib/abandonReason'
import { isActiveCollectionGame } from '../lib/releaseStatus'

// The screen the app opens on: what's new (`children`, App's banners), what you
// are playing, and what could be next.
export function NowView({ games, onOpen, onPickDeveloper, playNext, children }) {
  const playing = games.filter(g => g.status === 'Playing' && isActiveCollectionGame(g))
    .sort((a, b) => a.title.localeCompare(b.title))
  const again = secondChances(games)
  const month = (date) => new Date(`${date.slice(0, 10)}T00:00`).toLocaleDateString([], { month: 'long', year: 'numeric' })
  return (
    <div className="cd-now">
      {children}
      <section className="cd-panel cd-section">
        <h3>{playing.length > 0 && <span className="cd-led" aria-hidden="true" />}PLAYING NOW</h3>
        {playing.length > 0
          ? <div className="cd-rows">{playing.map(g => <GameRow key={g.id} game={g} onOpen={onOpen} onPickDeveloper={onPickDeveloper} />)}</div>
          : <p className="cd-text-muted">Nothing on the go. Start one from the list below.</p>}
      </section>
      <PlayNextView games={games} {...playNext} onOpen={onOpen} />
      {again.length > 0 && (
        <section className="cd-panel cd-section">
          <h3>SECOND CHANCE?</h3>
          <p className="cd-text-muted">You dropped {again.length === 1 ? 'this' : 'these'} at the wrong moment, over six months ago.</p>
          <div className="cd-rows">{again.map(g => <GameRow key={g.id} game={g} onOpen={onOpen} onPickDeveloper={onPickDeveloper} note={`Since ${month(g.abandonedAt)}`} />)}</div>
        </section>
      )}
    </div>
  )
}
