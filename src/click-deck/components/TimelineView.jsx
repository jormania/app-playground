import React, { useEffect, useRef } from 'react'
import { GameCard } from './GameCard'
import { GameRow } from './GameRow'
import { DecadeCard, DecadeJump, decadesIn } from './DecadeCard'
import { isRecentlyReleasedWithinDays } from '../lib/releaseTracking'

// A freshly-flipped Coming Soon -> Released game also appears in the Watchlist's
// Recently Released section for a full 365 days — this tighter 30-day
// window is what makes the Timeline card read as "this just landed" rather
// than the two views looking like they're showing duplicated entries.
const NEW_RIBBON_DAYS = 30

// "0 RECORDS FOUND" used to be the one answer to three different situations:
// an empty collection, a search that matched nothing, and a status/tag
// filter that excluded everything. Each now says which it is and offers the
// way out, in the same terminal voice. Without a context (older callers,
// tests) it falls back to the original two lines.
export function TimelineEmptyState({ context }) {
  const filters = []
  if (context?.searchQuery) filters.push(`SEARCH "${context.searchQuery}"`)
  if (context?.statusFilter && context.statusFilter !== 'All') filters.push(context.statusFilter === 'Play Next' ? 'PLAY NEXT' : `STATUS ${context.statusFilter.toUpperCase()}`)
  if (context?.activeDevelopers?.length > 0) filters.push(`DEVELOPER ${context.activeDevelopers.join(' + ')}`)
  if (context?.activeTags?.length > 0) filters.push(`TAGS ${context.activeTags.join(' + ')}`)
  if (context?.activeFilters?.length > 0) filters.push(...context.activeFilters)

  if (context && context.collectionCount === 0) {
    return (
      <div className="cd-empty-terminal cd-panel">
        <p className="cd-empty-line">&gt; COLLECTION EMPTY.</p>
        {context.comingSoonCount > 0 && (
          <p className="cd-empty-line cd-empty-hint">
            &gt; {context.comingSoonCount} UNRELEASED {context.comingSoonCount === 1 ? 'TITLE WAITS' : 'TITLES WAIT'} ON THE WATCHLIST.{' '}
            <button type="button" className="cd-btn-icon" onClick={context.onOpenWatchlist}>OPEN WATCHLIST</button>
          </p>
        )}
        <p className="cd-empty-line blink">&gt; PRESS [+] OR N TO LOG YOUR FIRST GAME_</p>
        <button type="button" className="cd-btn-icon cd-empty-action" onClick={context.onAddGame}>[+] NEW ENTRY</button>
      </div>
    )
  }

  if (context && filters.length > 0) {
    return (
      <div className="cd-empty-terminal cd-panel">
        <p className="cd-empty-line">&gt; QUERY EXECUTED... 0 OF {context.collectionCount} RECORDS MATCH.</p>
        <p className="cd-empty-line cd-empty-hint">&gt; ACTIVE: {filters.join(' · ')}</p>
        <button type="button" className="cd-btn-icon cd-empty-action" onClick={context.onClearFilters}>[CLEAR FILTERS]</button>
      </div>
    )
  }

  return (
    <div className="cd-empty-terminal cd-panel">
      <p className="cd-empty-line">&gt; QUERY EXECUTED...</p>
      <p className="cd-empty-line blink">&gt; 0 RECORDS FOUND. WAITING FOR INPUT_</p>
    </div>
  )
}

// `byYear` when the list is in release order: only then do year badges in the
// compact list, and the decade buttons, make sense.
export function TimelineView({ games, onOpen, onEdit, onUpdateStatus, onTogglePlayNext, onSetReason, onPickDeveloper, onPickTag, emptyContext, compact = false, byYear = false }) {
  const timelineRef = useRef(null)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view')
          } else {
            entry.target.classList.remove('in-view')
          }
        })
      },
      { threshold: 0.1, rootMargin: '-10% 0px -20% 0px' }
    )

    if (timelineRef.current) {
      const nodes = timelineRef.current.querySelectorAll('.cd-timeline-node')
      nodes.forEach(node => observer.observe(node))
    }

    return () => observer.disconnect()
  }, [games, compact])

  if (games.length === 0) {
    return <TimelineEmptyState context={emptyContext} />
  }

  // Adjust scan duration based on the number of games so it doesn't zip too fast
  const scanDuration = Math.max(4, games.length * 0.6);

  // Each decade opens with its own title, which is where its button lands.
  const { decades, openers } = decadesIn(games, byYear)

  return (
    <>
    <DecadeJump decades={decades} />
    <div className={`cd-timeline ${compact ? 'is-compact' : ''}`} ref={timelineRef}>
      <div className="cd-timeline-line">
        <div className="cd-timeline-glow" style={{ animationDuration: `${scanDuration}s` }}></div>
      </div>
      {games.map((game, i) => (
        <React.Fragment key={game.id}>
        {openers.has(game.id) && <DecadeCard {...openers.get(game.id)} />}
        <div className="cd-timeline-node">
          <div className="cd-timeline-marker"></div>
          <div className="cd-timeline-content">
            {(!compact || (byYear && games[i - 1]?.year !== game.year)) && <div className="cd-timeline-year-badge">YEAR: {game.year}</div>}
            {compact
              ? <GameRow game={game} onOpen={onOpen} onPickDeveloper={onPickDeveloper} />
              : <GameCard game={game} onOpen={onOpen} onEdit={onEdit} onUpdateStatus={onUpdateStatus} onTogglePlayNext={onTogglePlayNext} onSetReason={onSetReason} onPickDeveloper={onPickDeveloper} onPickTag={onPickTag} isNew={isRecentlyReleasedWithinDays(game, NEW_RIBBON_DAYS)} />}
          </div>
        </div>
        </React.Fragment>
      ))}

      <style>{`
        .cd-timeline {
          position: relative;
          padding: 2rem 0;
        }
        .cd-timeline-line {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 1rem;
          width: 2px;
          background: var(--cd-border-color);
          overflow: hidden;
        }
        .cd-timeline-glow {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 15vh;
          background: linear-gradient(to bottom, transparent, var(--cd-accent-cyan), transparent);
          animation-name: scan;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
        }
        @keyframes scan {
          0% { top: -20%; }
          100% { top: 120%; }
        }
        .cd-timeline-node {
          display: flex;
          align-items: flex-start;
          margin-bottom: 2rem;
          position: relative;
          opacity: 0.5;
          transform: translateX(-10px);
          transition: all 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .cd-timeline-node.in-view {
          opacity: 1;
          transform: translateX(0);
        }
        .cd-timeline-marker {
          position: absolute;
          left: calc(1rem - 5px);
          top: 0.5rem;
          width: 12px;
          height: 12px;
          background: var(--cd-bg-dark);
          border: 2px solid var(--cd-border-color);
          z-index: 1;
          transition: all 0.5s ease;
        }
        .cd-timeline-node.in-view .cd-timeline-marker {
          border-color: var(--cd-accent-cyan);
          background: var(--cd-accent-cyan-dim);
          box-shadow: 0 0 10px var(--cd-accent-cyan-glow);
          transform: scale(1.2);
        }
        .cd-timeline-content {
          flex: 1;
          min-width: 0;
          padding-left: 3rem;
        }
        .cd-timeline-year-badge {
          display: inline-block;
          font-family: var(--cd-font-terminal);
          font-size: 0.85rem;
          color: var(--cd-text-muted);
          background: var(--cd-bg-panel);
          border: 1px solid var(--cd-border-color);
          padding: 0.2rem 0.6rem;
          margin-bottom: 0.8rem;
          transition: all 0.5s ease;
        }
        .cd-timeline-node.in-view .cd-timeline-year-badge {
          color: var(--cd-accent-cyan);
          border-color: var(--cd-accent-cyan);
          box-shadow: 0 0 8px var(--cd-accent-cyan-glow);
        }
        .cd-empty {
          padding: 2rem;
          text-align: center;
          font-family: var(--cd-font-terminal);
          color: var(--cd-text-muted);
          font-size: 1.2rem;
        }

        .cd-timeline.is-compact { padding-top: 1rem; }
        .is-compact .cd-timeline-node { margin-bottom: 0.5rem; opacity: 1; transform: none; }
        .is-compact .cd-timeline-marker { display: none; }
        .is-compact .cd-timeline-year-badge { margin: 0.6rem 0 0.5rem; }

        @media (max-width: 600px) {
          .is-compact .cd-timeline-content { padding-left: 1.9rem; }
          .cd-timeline-content {
            padding-left: 2.5rem;
          }
        }
      `}</style>
    </div>
    </>
  )
}
