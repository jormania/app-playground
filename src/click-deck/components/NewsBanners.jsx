import React from 'react'
import { DrumRollIcon } from './WatchlistView'

function Banner({ className, icon, text, label = text, onOpen, onDismiss, dismissClass = '' }) {
  return (
    <div className={className}>
      <button type="button" className="cd-banner-open" onClick={onOpen} aria-label={label}>
        <span className="cd-banner-icon" aria-hidden="true">{icon}</span>
        <span className="cd-banner-text">{text}</span>
        <span className="cd-banner-cta">[VIEW]</span>
      </button>
      {/* Absent in "always show": the banner would only come straight back. */}
      {onDismiss && (
        <button type="button" className={`cd-banner-dismiss ${dismissClass}`} onClick={onDismiss} aria-label="Dismiss for 24 hours">[X]</button>
      )}
    </div>
  )
}

// What has changed since you last looked, at the top of the opening screen: games
// on sale, games just out, and the next one due. Each can be put away for a day, or
// kept for good in Settings.
export function NewsBanners({ saleCount, releasedCount, nextOut, onOpenSales, onOpenWatchlist, onDismissSales, onDismissReleases, onDismissNextOut }) {
  return (
    <div className="cd-news">
      {saleCount > 0 && (
        <Banner className="cd-discount-banner" icon="🔥" onOpen={onOpenSales} onDismiss={onDismissSales}
          text={`${saleCount} ${saleCount === 1 ? 'BACKLOG GAME' : 'BACKLOG GAMES'} ON SALE!`} />
      )}
      {releasedCount > 0 && (
        <Banner className="cd-release-banner" icon="🎉" onOpen={onOpenWatchlist} onDismiss={onDismissReleases}
          text={`${releasedCount} ${releasedCount === 1 ? 'GAME' : 'GAMES'} JUST RELEASED!`} />
      )}
      {nextOut && (
        <Banner className="cd-upcoming-banner" icon={<DrumRollIcon className="cd-drum-roll" />} onOpen={onOpenWatchlist} onDismiss={onDismissNextOut}
          text={<>NEXT UP: {nextOut.title} <span className="cd-upcoming-date">{nextOut.releaseDate || nextOut.year || 'TBA'}</span></>}
          label={`Next up: ${nextOut.title}, ${nextOut.releaseDate || nextOut.year || 'TBA'}. Open the Watchlist`} />
      )}
    </div>
  )
}
