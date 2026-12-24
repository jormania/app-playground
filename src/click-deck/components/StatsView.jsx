import React, { useMemo } from 'react'
import { computeTagAffinity, computeStudioAffinity, judgedGames } from '../lib/randomWeighting'
import { Leaning } from './Leaning'
import { eraOf } from '../lib/collectionFilters'
import { isCompletedWithinDays, countUndatedCompleted, COMPLETION_WINDOWS } from '../lib/completionTracking'
import { lengthBucketOf, LENGTH_BUCKETS } from '../lib/lengthBuckets'
import { hasReviewData, steamReviewScore } from '../lib/steamReviews'

// Fewer games than this say more about luck than about you.
const MIN_TAG_GAMES = 3
const MIN_DEVELOPER_GAMES = 2

// `games` is already without Coming Soon and Ignored ones (App.jsx). Counts here
// lead to the games behind them: `onShow` opens the Collection on a status or a
// decade, `onPickTag` / `onPickDeveloper` on a tag or a developer.
// A label that leads to the games behind its number.
function StatLink({ onClick, className = 'label', children }) {
  return onClick
    ? <button type="button" className={`cd-developer-link ${className}`} onClick={onClick}>{children}</button>
    : <span className={className}>{children}</span>
}

function TasteList({ title, items, onPick }) {
  if (items.length === 0) return null
  return (
    <div className="cd-sub-panel">
      <h4>{title}</h4>
      <ul className="cd-stat-list slim">
        {items.map(t => (
          <li key={t.name}>
            <StatLink onClick={onPick && (() => onPick(t.name))}>{t.name}</StatLink>
            <span className="val">{t.score.toFixed(1)}★ <span className="cd-taste-count">{t.count} games</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StatsView({ games, onShow, onPickTag, onPickDeveloper }) {
  const stats = useMemo(() => {
    if (!games || games.length === 0) return null;

    // 1. Global Overview
    const totalGames = games.length;
    const completed = games.filter(g => g.status === 'Completed').length;
    const backlog = games.filter(g => g.status === 'Backlog').length;
    const playing = games.filter(g => g.status === 'Playing').length;
    const abandoned = games.filter(g => g.status === 'Abandoned').length;
    
    const ratedGames = games.filter(g => g.rating !== null && g.rating !== undefined);
    const avgRating = ratedGames.length > 0 
      ? (ratedGames.reduce((acc, g) => acc + g.rating, 0) / ratedGames.length).toFixed(2)
      : 'N/A';

    // 2. Era Breakdown
    const validYears = games.filter(g => g.year).map(g => g.year);
    const oldest = validYears.length > 0 ? Math.min(...validYears) : 'N/A';
    const newest = validYears.length > 0 ? Math.max(...validYears) : 'N/A';
    
    const decades = games.reduce((acc, g) => {
      if (!g.year) return acc;
      const decade = Math.floor(g.year / 10) * 10;
      acc[`${decade}s`] = (acc[`${decade}s`] || 0) + 1;
      return acc;
    }, {});
    const sortedDecades = Object.entries(decades).sort((a, b) => a[0].localeCompare(b[0]));

    // 3. Taste, by the same scores the random pick uses: a few ratings only
    // nudge a tag, and a game you abandoned without rating counts against it.
    const rank = ({ affinity }, min) => Object.entries(affinity)
      .filter(([, v]) => v.count >= min).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.score - a.score)
    const tagTaste = computeTagAffinity(games)
    const studioTaste = computeStudioAffinity(games)
    const rankedTags = rank(tagTaste, MIN_TAG_GAMES)
    const taste = {
      judged: judgedGames(games).length,
      usual: tagTaste.usual,
      likes: rankedTags.filter(t => t.score > tagTaste.usual).slice(0, 5),
      dislikes: rankedTags.filter(t => t.score < tagTaste.usual).slice(-5).reverse(),
      developers: rank(studioTaste, MIN_DEVELOPER_GAMES).filter(d => d.score > studioTaste.usual).slice(0, 5)
    }

    // 5. Financials — whole dollars only, no cents, so the stat boxes don't
    // overflow their fixed width at higher totals.
    const gamesWithPrice = games.filter(g => g.price !== null && g.price !== undefined);
    const backlogValue = Math.round(gamesWithPrice.filter(g => g.status === 'Backlog').reduce((sum, g) => sum + g.price, 0));
    const completedValue = Math.round(gamesWithPrice.filter(g => g.status === 'Completed').reduce((sum, g) => sum + g.price, 0));
    const avgPrice = gamesWithPrice.length > 0 ? Math.round(gamesWithPrice.reduce((sum, g) => sum + g.price, 0) / gamesWithPrice.length) : 'N/A';

    // The most recent nightly-cron sync across the whole collection — with no
    // indicator of this anywhere, there's no way to tell whether prices are
    // current or the cron silently stopped running.
    const syncTimestamps = games.map(g => g.priceUpdatedAt).filter(Boolean).map(d => new Date(d).getTime());
    const lastPriceSync = syncTimestamps.length > 0 ? new Date(Math.max(...syncTimestamps)) : null;

    // 6. Completion Velocity — how many Completed games fall inside each
    // trailing window. Undated Completed entries (pre-R2, or a game marked
    // Completed before the schema patch) still count toward ALL-TIME but can
    // never match a window — surfaced separately rather than silently
    // under-counting the windows.
    const velocity = {
      m1: games.filter(g => isCompletedWithinDays(g, COMPLETION_WINDOWS['1mo'])).length,
      m3: games.filter(g => isCompletedWithinDays(g, COMPLETION_WINDOWS['3mo'])).length,
      m6: games.filter(g => isCompletedWithinDays(g, COMPLETION_WINDOWS['6mo'])).length,
      m12: games.filter(g => isCompletedWithinDays(g, COMPLETION_WINDOWS['12mo'])).length,
      allTime: completed,
      undatedCount: countUndatedCompleted(games)
    };

    // 7. Playtime Analysis — HLTB "Main + Sides" length, backlog/completed
    // hours as an honest "hours ahead of you" / "hours behind you" pair,
    // rather than folding them into one meaningless total.
    const gamesWithLength = games.filter(g => g.lengthHours !== null && g.lengthHours !== undefined);
    const backlogHours = Math.round(games.filter(g => g.status === 'Backlog').reduce((sum, g) => sum + (g.lengthHours || 0), 0));
    const completedHours = Math.round(games.filter(g => g.status === 'Completed').reduce((sum, g) => sum + (g.lengthHours || 0), 0));
    const avgLength = gamesWithLength.length > 0
      ? (gamesWithLength.reduce((sum, g) => sum + g.lengthHours, 0) / gamesWithLength.length).toFixed(1)
      : 'N/A';
    const longestGame = gamesWithLength.length > 0 ? gamesWithLength.reduce((a, b) => b.lengthHours > a.lengthHours ? b : a) : null;
    const shortestGame = gamesWithLength.length > 0 ? gamesWithLength.reduce((a, b) => b.lengthHours < a.lengthHours ? b : a) : null;
    const lengthBucketCounts = Object.keys(LENGTH_BUCKETS).map(bucket => [
      bucket, gamesWithLength.filter(g => lengthBucketOf(g.lengthHours) === bucket).length
    ]);
    const playtime = {
      backlogHours, completedHours, avgLength, longestGame, shortestGame,
      lengthBucketCounts, trackedCount: gamesWithLength.length
    };

    // 8. Steam Review Consensus — a separate signal from your own 1-5★
    // rating above, never conflated with it. "Most acclaimed" ranks by the
    // same Wilson-adjusted score the random pick's weighting and the Collection's sort use (not
    // raw %), so a 3-review fluke can't take the top spot. The agreement
    // line compares your rating against Steam's on the same games (both
    // normalized to a 0-100 scale) rather than claiming a real statistical
    // correlation — an honest average gap, not an overclaimed metric.
    const gamesWithReviewData = games.filter(hasReviewData);
    const avgSteamPercent = gamesWithReviewData.length > 0
      ? (gamesWithReviewData.reduce((sum, g) => sum + g.steamReviewPercent, 0) / gamesWithReviewData.length).toFixed(1)
      : 'N/A';
    const mostAcclaimed = gamesWithReviewData.length > 0
      ? gamesWithReviewData.reduce((best, g) => steamReviewScore(g) > steamReviewScore(best) ? g : best)
      : null;
    const comparableGames = gamesWithReviewData.filter(g => g.rating !== null && g.rating !== undefined);
    let agreementGap = null;
    if (comparableGames.length > 0) {
      const avgYours = comparableGames.reduce((sum, g) => sum + (g.rating / 5) * 100, 0) / comparableGames.length;
      const avgSteam = comparableGames.reduce((sum, g) => sum + g.steamReviewPercent, 0) / comparableGames.length;
      agreementGap = { diff: avgYours - avgSteam, count: comparableGames.length };
    }
    const steamConsensus = { checkedCount: gamesWithReviewData.length, avgPercent: avgSteamPercent, mostAcclaimed, agreementGap };

    return {
      totalGames, completed, backlog, playing, abandoned, avgRating,
      oldest, newest, sortedDecades,
      taste,
      backlogValue, completedValue, avgPrice, gamesWithPriceCount: gamesWithPrice.length,
      lastPriceSync, velocity, playtime, steamConsensus
    };
  }, [games]);

  if (!stats) {
    return (
      <div className="cd-panel">
        <p className="cd-text-muted">INSUFFICIENT DATA TO COMPILE STATISTICS.</p>
      </div>
    );
  }

  const toPercent = (num, total) => ((num / total) * 100).toFixed(1) + '%';

  return (
    <div className="cd-stats-container">
      <div className="cd-stats-header">
        <h2>STATS</h2>
        <div className="cd-stats-summary">
          <div className="cd-stat-box primary">
            <span className="cd-stat-val">{stats.totalGames}</span>
            <span className="cd-stat-label">TOTAL ENTRIES</span>
          </div>
          <div className="cd-stat-box">
            <span className="cd-stat-val">{stats.avgRating}</span>
            <span className="cd-stat-label">AVG RATING</span>
          </div>
          <div className="cd-stat-box">
            <span className="cd-stat-val">{toPercent(stats.completed, stats.totalGames)}</span>
            <span className="cd-stat-label">COMPLETION RATE</span>
          </div>
          <div className="cd-stat-box">
            <span className="cd-stat-val" style={{ color: 'var(--cd-accent-amber)' }}>{stats.playtime.backlogHours}h</span>
            <span className="cd-stat-label">STILL TO PLAY</span>
          </div>
        </div>
      </div>

      <div className="cd-stats-grid">
        {/* Status Breakdown */}
        <div className="cd-panel">
          <h3>STATUS_MATRIX</h3>
          <ul className="cd-stat-list">
            {['Completed', 'Playing', 'Backlog', 'Abandoned'].map(status => (
              <li key={status}>
                <StatLink onClick={onShow && (() => onShow({ status }))}>{status.toUpperCase()}</StatLink>
                <span className="val">{stats[status.toLowerCase()]}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="cd-panel">
          <h3>YOUR_TASTE</h3>
          {stats.taste.likes.length + stats.taste.dislikes.length + stats.taste.developers.length === 0 ? (
            <p className="cd-text-muted">Rate or abandon a few more games and this fills in.</p>
          ) : (
            <>
              <TasteList title="TAGS YOU LIKE MOST" items={stats.taste.likes} onPick={onPickTag} />
              <TasteList title="TAGS YOU LIKE LEAST" items={stats.taste.dislikes} onPick={onPickTag} />
              <TasteList title="DEVELOPERS YOU LIKE MOST" items={stats.taste.developers} onPick={onPickDeveloper} />
              <p className="cd-price-sync-note">
                From {stats.taste.judged} games you rated or abandoned; your usual is {stats.taste.usual.toFixed(1)}★. A game abandoned without a rating counts as 2★, a reason for abandoning counts only against the tags it is about, and a few games move a score less than many. The random pick uses the same scores.
              </p>
            </>
          )}
          <Leaning />
        </div>

        {/* Completion Velocity */}
        <div className="cd-panel">
          <h3>COMPLETION_VELOCITY</h3>
          <ul className="cd-stat-list">
            <li><span className="label">LAST 30D</span> <span className="val">{stats.velocity.m1}</span></li>
            <li><span className="label">LAST 3MO</span> <span className="val">{stats.velocity.m3}</span></li>
            <li><span className="label">LAST 6MO</span> <span className="val">{stats.velocity.m6}</span></li>
            <li><span className="label">LAST 12MO</span> <span className="val">{stats.velocity.m12}</span></li>
            <li><span className="label">ALL-TIME</span> <span className="val">{stats.velocity.allTime}</span></li>
          </ul>
          {stats.velocity.undatedCount > 0 && (
            <p className="cd-price-sync-note">
              * {stats.velocity.undatedCount} completed {stats.velocity.undatedCount === 1 ? 'entry has' : 'entries have'} no Completed At date — counted in ALL-TIME only.
            </p>
          )}
        </div>

        {/* Financials Breakdown */}
        <div className="cd-panel">
          <h3>FINANCIAL_OVERVIEW</h3>
          <p className="cd-text-muted cd-panel-note">At today's Steam prices, not what you paid.</p>
          <ul className="cd-stat-list">
            <li><span className="label">BACKLOG VALUE</span> <span className="val">${stats.backlogValue}</span></li>
            <li><span className="label">COMPLETED VALUE</span> <span className="val">${stats.completedValue}</span></li>
            <li><span className="label">AVG PRICE</span> <span className="val">${stats.avgPrice}</span></li>
            <li><span className="label">PRICED GAMES</span> <span className="val">{stats.gamesWithPriceCount}</span></li>
          </ul>
          <p className="cd-price-sync-note">
            {stats.lastPriceSync
              ? `PRICES LAST SYNCED: ${stats.lastPriceSync.toLocaleDateString()}`
              : 'PRICES LAST SYNCED: NEVER'}
          </p>
        </div>

        {/* Steam Review Consensus — a separate signal from your own 1-5★
            rating panel above; never merged into it. */}
        <div className="cd-panel">
          <h3>STEAM_CONSENSUS</h3>
          <ul className="cd-stat-list">
            <li><span className="label">CHECKED</span> <span className="val">{stats.steamConsensus.checkedCount}</span></li>
            <li><span className="label">AVG STEAM RATING</span> <span className="val">{stats.steamConsensus.avgPercent}{stats.steamConsensus.avgPercent !== 'N/A' ? '%' : ''}</span></li>
          </ul>
          {stats.steamConsensus.mostAcclaimed && (
            <p className="cd-price-sync-note">
              MOST ACCLAIMED: {stats.steamConsensus.mostAcclaimed.title} ({stats.steamConsensus.mostAcclaimed.steamReviewDesc}, {Math.round(stats.steamConsensus.mostAcclaimed.steamReviewPercent)}%)
            </p>
          )}
          {stats.steamConsensus.agreementGap ? (
            <p className="cd-price-sync-note">
              {Math.abs(stats.steamConsensus.agreementGap.diff) < 1
                ? `OVER ${stats.steamConsensus.agreementGap.count} GAMES YOU'VE RATED, YOUR SCORE (★ ×20) TRACKS STEAM'S % CLOSELY`
                : `OVER ${stats.steamConsensus.agreementGap.count} GAMES YOU'VE RATED, YOUR SCORE (★ ×20) AVERAGES ${Math.abs(stats.steamConsensus.agreementGap.diff).toFixed(0)} PTS ${stats.steamConsensus.agreementGap.diff > 0 ? 'HIGHER' : 'LOWER'} THAN STEAM'S %`}
            </p>
          ) : (
            <p className="cd-price-sync-note">NO OVERLAP YET BETWEEN YOUR RATINGS AND CHECKED STEAM REVIEWS.</p>
          )}
        </div>

        {/* Playtime Analysis — HLTB "Main + Sides" length */}
        <div className="cd-panel">
          <h3>PLAYTIME_ANALYSIS</h3>
          <ul className="cd-stat-list">
            <li><span className="label">BACKLOG HOURS</span> <span className="val">{stats.playtime.backlogHours}h</span></li>
            <li><span className="label">COMPLETED HOURS</span> <span className="val">{stats.playtime.completedHours}h</span></li>
            <li><span className="label">AVG LENGTH</span> <span className="val">{stats.playtime.avgLength}{stats.playtime.avgLength !== 'N/A' ? 'h' : ''}</span></li>
            {stats.playtime.longestGame && (
              <li><span className="label">LONGEST</span> <span className="val">{stats.playtime.longestGame.title} ({stats.playtime.longestGame.lengthHours}h)</span></li>
            )}
            {stats.playtime.shortestGame && (
              <li><span className="label">SHORTEST</span> <span className="val">{stats.playtime.shortestGame.title} ({stats.playtime.shortestGame.lengthHours}h)</span></li>
            )}
          </ul>
          {stats.playtime.trackedCount > 0 ? (
            <div className="cd-bar-chart">
              {stats.playtime.lengthBucketCounts.map(([bucket, count]) => {
                const maxCount = Math.max(...stats.playtime.lengthBucketCounts.map(b => b[1]), 1);
                const width = (count / maxCount) * 100;
                return (
                  <div key={bucket} className="cd-bar-row">
                    <span className="cd-bar-label" style={{ width: '60px' }}>{bucket.toUpperCase()}</span>
                    <div className="cd-bar-track">
                      <div className="cd-bar-fill" style={{ width: `${width}%` }}></div>
                    </div>
                    <span className="cd-bar-val">{count}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="cd-price-sync-note">NO LENGTH DATA YET — FETCH HLTB FROM THE EDITOR.</p>
          )}
        </div>

        {/* Timeline Breakdown */}
        <div className="cd-panel">
          <h3>TEMPORAL_DISTRIBUTION</h3>
          <ul className="cd-stat-list">
            <li><span className="label">OLDEST FILE</span> <span className="val">{stats.oldest}</span></li>
            <li><span className="label">NEWEST FILE</span> <span className="val">{stats.newest}</span></li>
          </ul>
          <div className="cd-bar-chart">
            {stats.sortedDecades.map(([decade, count]) => {
              const maxCount = Math.max(...stats.sortedDecades.map(d => d[1]));
              const width = (count / maxCount) * 100;
              return (
                <div key={decade} className="cd-bar-row">
                  <StatLink className="cd-bar-label" onClick={onShow && (() => onShow({ era: eraOf(parseInt(decade)) }))}>{decade}</StatLink>
                  <div className="cd-bar-track">
                    <div className="cd-bar-fill" style={{ width: `${width}%` }}></div>
                  </div>
                  <span className="cd-bar-val">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        </div>
      <style>{`
        .cd-stats-container {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }
        .cd-stats-header {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .cd-stats-header h2 {
          margin: 0;
          color: var(--cd-accent-cyan);
          letter-spacing: 2px;
          border-bottom: 2px solid var(--cd-accent-cyan);
          display: inline-block;
          padding-bottom: 0.5rem;
          width: fit-content;
        }
        .cd-stats-summary {
          display: flex;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .cd-stat-box {
          background: var(--cd-bg-dark);
          border: 1px solid var(--cd-border-color);
          padding: 1rem 1.5rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          min-width: 150px;
          flex: 1;
        }
        .cd-stat-box.primary {
          border-color: var(--cd-accent-cyan);
          box-shadow: inset 0 0 10px rgba(0, 255, 255, 0.1);
        }
        .cd-stat-box.primary .cd-stat-val {
          color: var(--cd-accent-cyan);
          text-shadow: 0 0 8px var(--cd-accent-cyan-glow);
        }
        .cd-stat-val {
          font-size: 2.5rem;
          font-weight: bold;
          font-family: var(--cd-font-sans);
          color: var(--cd-text-primary);
        }
        .cd-stat-label {
          font-size: 0.8rem;
          color: var(--cd-text-muted);
          letter-spacing: 1px;
          margin-top: 0.5rem;
        }
        .cd-stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
          gap: 1.5rem;
        }
        .cd-panel h3 {
          margin-top: 0;
          margin-bottom: 1rem;
          color: var(--cd-text-muted);
          font-size: 1.1rem;
          border-bottom: 1px dashed var(--cd-border-color);
          padding-bottom: 0.5rem;
        }
        .cd-sub-panel {
          margin-top: 1rem;
        }
        .cd-sub-panel h4 {
          margin: 0 0 0.5rem 0;
          font-size: 0.85rem;
          color: var(--cd-accent-cyan);
          opacity: 0.8;
        }
        .cd-price-sync-note {
          margin: 1rem 0 0;
          font-size: 0.85rem;
          color: var(--cd-text-muted);
          letter-spacing: 0.5px;
        }
        .cd-stat-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .cd-stat-list li {
          display: flex;
          justify-content: space-between;
          gap: 1rem;
          border-bottom: 1px solid rgba(255,255,255,0.05);
          padding-bottom: 0.2rem;
        }
        .cd-stat-list.slim li {
          font-size: 0.9rem;
        }
        .cd-stat-list li .label {
          color: var(--cd-text-primary);
        }
        .cd-stat-list:not(.slim) li .label { flex-shrink: 0; }
        .cd-stat-list li .val {
          color: var(--cd-accent-amber);
          font-weight: bold;
          text-align: right;
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .cd-taste-count { color: var(--cd-text-muted); font-weight: normal; }
        .cd-panel-note { margin: 0 0 0.8rem; font-size: 0.85rem; }

        /* Bar Chart */
        .cd-bar-chart {
          margin-top: 1rem;
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }
        .cd-bar-row {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .cd-bar-label {
          width: 48px;
          flex-shrink: 0;
          font-size: 0.85rem;
          color: var(--cd-text-muted);
        }
        .cd-bar-track {
          flex: 1;
          height: 8px;
          background: rgba(255,255,255,0.05);
          border: 1px solid var(--cd-border-color);
        }
        .cd-bar-fill {
          height: 100%;
          background: var(--cd-accent-cyan);
          box-shadow: 0 0 5px var(--cd-accent-cyan-glow);
        }
        .cd-bar-val {
          min-width: 3ch;
          font-size: 0.8rem;
          text-align: right;
          color: var(--cd-text-primary);
        }
      `}</style>
    </div>
  )
}
