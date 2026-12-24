import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { DeveloperLink } from './DeveloperLink'
import { isPlayNext, playNextBlock } from '../lib/playNext'
import { ABANDON_REASONS, abandonReasonOf } from '../lib/abandonReason'
import { hasReviewData, wasReviewChecked, reviewAccentColor } from '../lib/steamReviews'

export function GameCard({ game, onEdit, onUpdateStatus, onTogglePlayNext, onSetReason, onPickDeveloper, onPickTag, onOpen, isNew = false }) {
  // Finishing a game here earns a stamp, once. Not on a card that opens finished.
  const [stamped, setStamped] = useState(false)
  const lastStatus = useRef(game.status)
  useEffect(() => {
    setStamped(game.status === 'Completed' && lastStatus.current !== 'Completed')
    lastStatus.current = game.status
  }, [game.status])

  const reason = abandonReasonOf(game)
  const CoverTag = game.appId ? 'a' : 'div'
  const statusColors = {
    'Backlog': 'var(--cd-status-backlog)',
    'Playing': 'var(--cd-status-playing)',
    'Completed': 'var(--cd-status-completed)',
    'Abandoned': 'var(--cd-status-abandoned)'
  }

  const getStatusColor = (status) => statusColors[status] || 'var(--cd-status-backlog)'

  // Some Journal/Notes entries have literal `**bold**`/`*italic*` markdown syntax
  // typed into a Notion rich-text segment instead of using Notion's own bold/italic
  // formatting — the multi-segment branch below otherwise renders each segment's
  // plain_text verbatim, so those asterisks show up literally. This converts just
  // that inline emphasis syntax (not full markdown) within a single segment's text.
  const renderInlineMarkdown = (text) => {
    if (!text) return text;
    const parts = text.split(/(\*\*.+?\*\*|\*.+?\*|_.+?_)/g).filter(Boolean);
    // A plain string with no markdown syntax splits into exactly its own single,
    // unmatched part — checking startsWith/endsWith below (rather than array
    // length) correctly distinguishes that from a segment that's ENTIRELY one
    // matched span, e.g. "**classic**" also splits to a single part.
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) return <em key={i}>{part.slice(1, -1)}</em>;
      return part;
    });
  }

  const renderNotionRichText = (richTextArray) => {
    if (!Array.isArray(richTextArray) || richTextArray.length === 0) return null;
    
    // Check if it's just a single unformatted string (which is what we create on local edit)
    // If so, fall back to ReactMarkdown so that manually typed markdown works.
    if (richTextArray.length === 1 && Object.keys(richTextArray[0].annotations).every(k => richTextArray[0].annotations[k] === false || richTextArray[0].annotations[k] === 'default')) {
      return <ReactMarkdown>{richTextArray[0].plain_text}</ReactMarkdown>;
    }

    return richTextArray.map((rt, i) => {
      let classes = [];
      let style = {};
      if (rt.annotations.bold) classes.push('cd-rt-bold');
      if (rt.annotations.italic) classes.push('cd-rt-italic');
      if (rt.annotations.strikethrough) classes.push('cd-rt-strike');
      if (rt.annotations.underline) classes.push('cd-rt-underline');
      if (rt.annotations.code) classes.push('cd-rt-code');
      
      if (rt.annotations.color && rt.annotations.color !== 'default') {
        const colorMap = {
          orange: '#d97736', purple: '#9065b0', red: '#e03e3e',
          blue: '#337ea9', yellow: '#d9971c', green: '#448361',
          brown: '#8f6e30', gray: '#9b9a97', pink: '#c14c8a'
        };
        style.color = colorMap[rt.annotations.color] || rt.annotations.color;
      }

      const Tag = rt.href ? 'a' : 'span';
      const props = { key: i, className: classes.join(' ') || undefined, style: Object.keys(style).length ? style : undefined };
      if (rt.href) {
        props.href = rt.href;
        props.target = '_blank';
        props.rel = 'noreferrer';
      }

      const content = renderInlineMarkdown(rt.plain_text);
      return React.createElement(Tag, props, content);
    });
  }

  return (
    <div className="cd-panel cd-game-card">
      {game.coverUrl ? (
        // A real <a> (rather than a div+onClick window.open()) so the link is a
        // genuine browser navigation — never popup-blocked, and works the same in
        // an installed PWA as in a regular tab. Plain div when there's no appId to link to.
        <CoverTag
          className="cd-game-cover"
          {...(game.appId ? { href: `https://store.steampowered.com/app/${game.appId}`, target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          <img
            src={game.coverUrl}
            alt={game.title}
            loading="lazy"
            onError={(e) => {
              e.target.style.display = 'none';
              e.target.parentElement.classList.add('fallback-cover');
            }}
          />
        </CoverTag>
      ) : (
        <div className="cd-game-cover fallback-cover"></div>
      )}
      {game.isDiscounted && <div className="cd-sale-badge">% SALE</div>}
      {isNew && <div className="cd-new-badge">NEW</div>}
      <div className="cd-game-header">
        <h3 className="cd-game-title">
          {onOpen ? <button type="button" className="cd-title-link" onClick={() => onOpen(game)}>{game.title}</button> : game.title}
        </h3>
        <div className="cd-game-actions">
          <button className="cd-btn-icon" onClick={() => onEdit(game)}>[E]DIT</button>
        </div>
      </div>
      <div className="cd-game-meta">
        <DeveloperLink className="cd-developer" name={game.developer} onPick={onPickDeveloper} />
        <span className="cd-separator">|</span>
        <span className="cd-status" style={{ color: getStatusColor(game.status) }}>
          [{game.status}]
        </span>
        {(game.status === 'Completed' || game.status === 'Abandoned') && (
          <>
            <span className="cd-separator">|</span>
            <span className="cd-rating" role="group" aria-label={`Rating: ${game.rating || 0} of 5 stars`}>
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  className="cd-rating-star"
                  style={{ color: game.rating >= star ? 'inherit' : 'var(--cd-text-muted)' }}
                  onClick={() => onUpdateStatus(game.id, game.status, star)}
                  aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                  aria-pressed={game.rating === star}
                >
                  {game.rating >= star ? '★' : '☆'}
                </button>
              ))}
            </span>
          </>
        )}
        {game.price !== null && game.price !== undefined && (
          <>
            <span className="cd-separator">|</span>
            <span className="cd-price" style={{ color: game.price === 0 ? 'var(--cd-accent-cyan)' : 'var(--cd-accent-amber)' }}>
              {game.price === 0 ? 'FREE' : `$${game.price.toFixed(2)}`}
            </span>
          </>
        )}
        {game.lengthHours !== null && game.lengthHours !== undefined && (
          <>
            <span className="cd-separator">|</span>
            <span className="cd-length">⏱ {game.lengthHours}h</span>
          </>
        )}
        {hasReviewData(game) ? (
          <>
            <span className="cd-separator">|</span>
            <span
              className="cd-steam-rating"
              style={{ color: reviewAccentColor(game.steamReviewDesc) }}
              title={`${game.steamReviewCount.toLocaleString()} Steam review${game.steamReviewCount === 1 ? '' : 's'}`}
            >
              {game.steamReviewDesc} ({Math.round(game.steamReviewPercent)}%)
            </span>
          </>
        ) : wasReviewChecked(game) ? (
          <>
            <span className="cd-separator">|</span>
            <span className="cd-steam-rating cd-steam-rating-empty">No reviews yet</span>
          </>
        ) : null}
      </div>
      
      <div className="cd-tags">
        {game.tags.map(tag => (
          onPickTag
            ? <button key={tag} type="button" className="cd-tag" onClick={() => onPickTag(tag)} aria-label={`Show games tagged ${tag}`}>{tag}</button>
            : <span key={tag} className="cd-tag">{tag}</span>
        ))}
      </div>

      {game.journalRich && game.journalRich.length > 0 ? (
        <div className="cd-journal cd-journal-rich">
          {renderNotionRichText(game.journalRich)}
        </div>
      ) : game.journal && (
        <div className="cd-journal">
          <ReactMarkdown>{game.journal}</ReactMarkdown>
        </div>
      )}

      {/* Status is one choice of four, so it is one joined strip. Play Next is
          a separate on/off, so it sits apart. Both use the main accent when on. */}
      <div className="cd-quick-update">
        {stamped && <div className="cd-stamp" aria-hidden="true" onAnimationEnd={() => setStamped(false)}>CASE CLOSED</div>}
        <div className="cd-status-strip" role="group" aria-label="Status">
          {['Backlog', 'Playing', 'Completed', 'Abandoned'].map(s => (
            <button
              key={s}
              type="button"
              className={`cd-quick-btn ${game.status === s ? 'active' : ''}`}
              aria-pressed={game.status === s}
              onClick={() => onUpdateStatus(game.id, s, game.rating)}
            >
              {s}
            </button>
          ))}
        </div>
        {/* Optional. Once picked, only the reason stays; tapping it opens the choice again. */}
        {onSetReason && game.status === 'Abandoned' && (
          <div className="cd-reason" role="group" aria-label="Why you abandoned it">
            <span className="cd-reason-label">{reason ? 'ABANDONED:' : 'WHY? (OPTIONAL)'}</span>
            {(reason ? [reason] : ABANDON_REASONS).map(r => (
              <button key={r} type="button" className={`cd-reason-btn ${r === reason ? 'active' : ''}`} aria-pressed={r === reason}
                aria-label={r === reason ? `${r}. Remove this reason` : r}
                onClick={() => onSetReason(game.id, r === reason ? null : r)}>
                {r}{r === reason && ' ×'}
              </button>
            ))}
          </div>
        )}
        {/* Absent, not disabled, on a game that can't be listed (Playing, Abandoned). */}
        {onTogglePlayNext && !playNextBlock(game) && (
          <button
            type="button"
            className={`cd-playnext-btn ${isPlayNext(game) ? 'active' : ''}`}
            aria-pressed={isPlayNext(game)}
            onClick={() => onTogglePlayNext(game.id)}
          >
            {isPlayNext(game) ? 'ON PLAY NEXT' : 'ADD TO PLAY NEXT'}
          </button>
        )}
      </div>

    </div>
  )
}
