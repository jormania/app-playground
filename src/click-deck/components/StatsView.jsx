import React, { useMemo, useState } from 'react'
import { computeTagAffinity, computeStudioAffinity, judgedGames } from '../lib/randomWeighting'
import {
  STATUSES, statusStats, backlogStats, steamStats, verdictStats, decadeStats, typeStats, moneyStats, finishedStats, bestMatches, lengthStats
} from '../lib/collectionStats'
import { Leaning } from './Leaning'
import { readLeaning } from '../lib/leaning'
import { eraOf } from '../lib/collectionFilters'

// Fewer games than this say more about luck than about you.
const MIN_TAG_GAMES = 3
const MIN_DEVELOPER_GAMES = 2

const dollars = (n) => `$${Math.round(n)}`
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const stars = (n) => (n == null ? '–' : `${n.toFixed(1)}★`)

// A label that leads to the games behind its number.
function StatLink({ onClick, className = 'label', children }) {
  return onClick
    ? <button type="button" className={`cd-developer-link ${className}`} onClick={onClick}>{children}</button>
    : <span className={className}>{children}</span>
}

function Panel({ title, children }) {
  return <section className="cd-panel"><h3>{title}</h3>{children}</section>
}

const Note = ({ children }) => <p className="cd-price-sync-note">{children}</p>

// One bar per row: a label, how full it is, and what it says at the end.
function Bars({ rows }) {
  return (
    <div className="cd-bar-chart">
      {rows.map(({ label, share, value, extra, onClick }) => (
        <div key={label} className="cd-bar-row">
          <span><StatLink className="cd-bar-label" onClick={onClick}>{label}</StatLink></span>
          <div className="cd-bar-track"><div className="cd-bar-fill" style={{ width: `${share * 100}%` }}></div></div>
          <span className="cd-bar-val cd-bar-main">{value}</span>
          {extra !== undefined && <span className="cd-bar-val cd-bar-extra">{extra}</span>}
        </div>
      ))}
    </div>
  )
}

const shareOf = (list, of) => { const top = Math.max(...list.map(of), 1); return (item) => of(item) / top }

function ScoreList({ title, items }) {
  if (items.length === 0) return null
  return (
    <div className={title ? 'cd-sub-panel' : undefined}>
      {title && <h4>{title}</h4>}
      <ul className="cd-stat-list slim">
        {items.map(({ name, value, count, onClick }) => (
          <li key={name}>
            <StatLink onClick={onClick}>{name}</StatLink>
            <span className="val">{value}{count && <span className="cd-taste-count"> {count}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// `games` is already without Coming Soon and Ignored ones (App.jsx). Most labels
// lead to what they count: `onShow` opens the Collection filtered, `onPickTag` /
// `onPickDeveloper` on a tag or a developer, `onOpenGame` a game's own page.
export function StatsView({ games, onShow, onPickTag, onPickDeveloper, onOpenGame, onOpenSales }) {
  const [leaning, setLeaning] = useState(readLeaning)
  const stats = useMemo(() => {
    if (!games || games.length === 0) return null
    // By the same scores the random pick uses: a few ratings only nudge a tag,
    // and a game you abandoned without rating counts against it.
    const rank = ({ affinity }, min) => Object.entries(affinity)
      .filter(([, v]) => v.count >= min).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.score - a.score)
    const tagTaste = computeTagAffinity(games)
    const studioTaste = computeStudioAffinity(games)
    const tags = rank(tagTaste, MIN_TAG_GAMES)
    return {
      status: statusStats(games), backlog: backlogStats(games), steam: steamStats(games), verdict: verdictStats(games),
      decades: decadeStats(games), types: typeStats(games), lengths: lengthStats(games), money: moneyStats(games), finished: finishedStats(games),
      taste: {
        judged: judgedGames(games).length,
        usual: tagTaste.usual,
        likes: tags.filter(t => t.score > tagTaste.usual).slice(0, 5),
        dislikes: tags.filter(t => t.score < tagTaste.usual).slice(-5).reverse(),
        developers: rank(studioTaste, MIN_DEVELOPER_GAMES).filter(d => d.score > studioTaste.usual).slice(0, 5)
      }
    }
  }, [games])
  const matches = useMemo(() => bestMatches(games || [], leaning), [games, leaning])

  if (!stats) {
    return (
      <div className="cd-panel">
        <p className="cd-text-muted">INSUFFICIENT DATA TO COMPILE STATISTICS.</p>
      </div>
    )
  }

  const { status, backlog, steam, verdict, decades, types, lengths, money, finished, taste } = stats
  const show = (what) => onShow && (() => onShow(what))
  const open = (game) => onOpenGame && (() => onOpenGame(game))
  const scored = (list, onPick) => list.map(t => ({
    name: t.name, value: stars(t.mean), count: plural(t.count, 'game'), onClick: onPick && (() => onPick(t.name))
  }))
  const against = (list) => list.map(g => ({
    name: g.title, value: `${g.rating}★`, count: `Steam ${Math.round(g.steamReviewPercent)}%`, onClick: open(g)
  }))
  const lengthShare = shareOf(backlog.buckets, b => b.count)
  const starShare = shareOf(verdict.stars, s => s.count)
  const decadeShare = shareOf(decades, d => d.count)

  return (
    <div className="cd-stats-container">
      <h2>STATS</h2>

      <section className="cd-panel cd-stats-status">
        <h3>{plural(status.total, 'GAME').toUpperCase()}</h3>
        <div className="cd-status-bar" aria-hidden="true">
          {STATUSES.map(s => status.counts[s] > 0 && <span key={s} className={`is-${s.toLowerCase()}`} style={{ flexGrow: status.counts[s] }}></span>)}
        </div>
        <div className="cd-status-key">
          {STATUSES.map(s => (
            <span key={s} className={`is-${s.toLowerCase()}`}>
              <StatLink onClick={show({ status: s })}>{s.toUpperCase()}</StatLink> <b>{status.counts[s]}</b>
            </span>
          ))}
        </div>
        {status.seenThrough !== null && <Note>Of the games you finished or gave up on, you saw {status.seenThrough}% through.</Note>}
      </section>

      <Panel title="YOUR_TASTE">
        {taste.likes.length + taste.dislikes.length + taste.developers.length === 0 ? (
          <p className="cd-text-muted">Rate or abandon a few more games and this fills in.</p>
        ) : (
          <>
            <div className="cd-taste-lists">
              <ScoreList title="TAGS YOU LIKE MOST" items={scored(taste.likes, onPickTag)} />
              <ScoreList title="TAGS YOU LIKE LEAST" items={scored(taste.dislikes, onPickTag)} />
              <ScoreList title="DEVELOPERS YOU LIKE MOST" items={scored(taste.developers, onPickDeveloper)} />
            </div>
            <Note>
              From {taste.judged} games you rated or abandoned; your usual is {taste.usual.toFixed(1)}★. Averages over a few games are trusted less than over many, which sets the order here and in the random pick.
            </Note>
          </>
        )}
        <Leaning onChange={setLeaning} />
      </Panel>

      <div className="cd-stats-columns">
        {/* In this order the columns come out level, two or three across. */}
        {matches.length > 0 && (
          <Panel title="BEST_MATCHES">
            <p className="cd-panel-note">The backlog games most like what you rate highly.</p>
            <ScoreList items={matches.map(g => ({
              name: g.title, value: g.lengthHours ? `${g.lengthHours}h` : '–',
              count: g.steamReviewPercent != null ? `Steam ${Math.round(g.steamReviewPercent)}%` : '', onClick: open(g)
            }))} />
          </Panel>
        )}

        <Panel title="BACKLOG_AHEAD">
          <p className="cd-stat-lead"><b>{backlog.hours}h</b> still to play{backlog.hours > 0 && <>, or {backlog.years < 1 ? plural(Math.max(1, Math.round(backlog.years * 12)), 'month') : `${backlog.years.toFixed(1)} years`} at an hour a day</>}</p>
          <Bars rows={backlog.buckets.map(b => ({
            label: b.label, share: lengthShare(b), value: b.count, extra: `${b.hours}h`,
            onClick: b.count > 0 ? show({ status: 'Backlog', filters: { length: b.name } }) : undefined
          }))} />
          {backlog.next.count > 0 && <Note>Play Next alone is {plural(backlog.next.count, 'game')}, {backlog.next.hours}h.</Note>}
          {backlog.unknown > 0 && <Note>{backlog.unknown} more without a length.</Note>}
          <ScoreList title="BEST FOR ONE EVENING" items={backlog.evening.map(g => ({
            name: g.title, value: `${g.lengthHours}h`, count: `Steam ${Math.round(g.steamReviewPercent)}%`, onClick: open(g)
          }))} />
        </Panel>

        <Panel title="BACKLOG_PRICE">
          <p className="cd-stat-lead"><b>{dollars(money.now)}</b> today{money.off > 0 && <>, {money.off}% under the full {dollars(money.full)}</>}</p>
          <ul className="cd-stat-list">
            <li><span className="label">PLAY NEXT</span> <span className="val">{dollars(money.playNext)}</span></li>
            <li><StatLink onClick={money.onSale > 0 ? onOpenSales : undefined}>ON SALE NOW</StatLink> <span className="val">{money.onSale}</span></li>
            <li><StatLink onClick={money.free > 0 ? show({ status: 'Backlog', filters: { price: 'Free' } }) : undefined}>FREE</StatLink> <span className="val">{money.free}</span></li>
          </ul>
          <Note>The whole backlog on Steam, including any you already own.{money.unpriced > 0 && ` ${plural(money.unpriced, 'game')} not counted, for want of a price.`}</Note>
          <Note>{money.lastSync ? `PRICES LAST SYNCED: ${money.lastSync.toLocaleDateString()}` : 'PRICES LAST SYNCED: NEVER'}</Note>
        </Panel>

        <Panel title="YOU_VS_STEAM">
          {steam.count === 0 ? <Note>Nothing yet that both you and Steam have rated.</Note> : (
            <>
              <p className="cd-panel-note">Your average, and how many games, by Steam's score.</p>
              <Bars rows={steam.bands.map(b => ({ label: b.label, share: (b.rating || 0) / 5, value: stars(b.rating), extra: b.count }))} />
              <ScoreList title="YOU LIKED MORE THAN USUAL" items={against(steam.higher)} />
              <ScoreList title="YOU LIKED LESS THAN USUAL" items={against(steam.lower)} />
            </>
          )}
        </Panel>

        {lengths.length > 0 && <Panel title="HOW_LONG_YOU_LAST">
          <table className="cd-stat-table">
            <thead><tr><th>LENGTH</th><th aria-label="Your rating">★</th><th>DONE</th><th>DROPPED</th></tr></thead>
            <tbody>
              {lengths.map(l => (
                <tr key={l.name}><td>{l.label}</td><td className="val">{stars(l.rating)}</td><td>{l.finished}</td><td>{l.dropped}</td></tr>
              ))}
            </tbody>
          </table>
        </Panel>}

        <Panel title="FINISHED_LATELY">
          {finished.latest.length > 0 && (
            <>
              <p className="cd-stat-lead"><b>{finished.month}</b> in 30 days, <b>{finished.year}</b> in 12 months</p>
              <ul className="cd-stat-list slim">
                {finished.latest.map(g => (
                  <li key={g.id}>
                    <StatLink onClick={open(g)}>{g.title}</StatLink>
                    <span className="val">{g.rating ? `${g.rating}★` : ''} <span className="cd-taste-count">{g.completedAt.slice(0, 10)}</span></span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {finished.undated > 0
            ? <Note>{finished.undated} finished {finished.undated === 1 ? 'game has' : 'games have'} no date.</Note>
            : finished.latest.length === 0 && <Note>Nothing finished yet.</Note>}
        </Panel>

        {types.length > 0 && <Panel title="HOW_IT_PLAYS">
          <table className="cd-stat-table">
            <thead><tr><th>TYPE</th><th aria-label="Your rating">★</th><th>RATED</th><th>WAITING</th></tr></thead>
            <tbody>
              {types.map(t => (
                <tr key={t.tag}>
                  <td><StatLink onClick={onPickTag && (() => onPickTag(t.tag))}>{t.tag}</StatLink></td>
                  <td className="val">{stars(t.rating)}</td><td>{t.rated}</td><td>{t.waiting}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>}

        <Panel title="YOUR_VERDICTS">
          <p className="cd-stat-lead"><b>{stars(verdict.average)}</b> on average</p>
          <Bars rows={verdict.stars.map(s => ({
            label: `${s.star}★`, share: starShare(s), value: s.count,
            onClick: s.count > 0 ? show({ filters: { rating: `${s.star}★` } }) : undefined
          }))} />
          <ScoreList title="WHY YOU STOPPED" items={verdict.reasons.map(r => ({ name: r.reason, value: r.count }))} />
        </Panel>

        <Panel title="BY_DECADE">
          <p className="cd-panel-note">Games you have, then your average and over how many.</p>
          <Bars rows={decades.map(d => ({
            label: `${d.decade}s`, share: decadeShare(d), value: d.count, extra: d.rating == null ? '–' : `${stars(d.rating)} (${d.rated})`, onClick: show({ era: eraOf(d.decade) })
          }))} />
        </Panel>
      </div>
      <style>{`
        .cd-stats-container { display: flex; flex-direction: column; gap: 1rem; }
        .cd-stats-container h2 {
          margin: 0; padding-bottom: 0.5rem; width: fit-content;
          color: var(--cd-accent-cyan); letter-spacing: 2px; border-bottom: 2px solid var(--cd-accent-cyan);
        }
        /* Panels keep their own height and pack under each other, so a tall one
           leaves no hole beside it. */
        .cd-stats-columns { columns: 300px; column-gap: 1rem; margin-bottom: -1rem; }
        .cd-stats-columns > .cd-panel { break-inside: avoid; margin-bottom: 1rem; }
        .cd-stats-container h3 {
          margin: 0 0 0.8rem; padding-bottom: 0.5rem; font-size: 1.1rem;
          color: var(--cd-text-muted); border-bottom: 1px dashed var(--cd-border-color);
        }
        .cd-status-bar { display: flex; gap: 2px; height: 18px; }
        .cd-status-bar span { flex-basis: 0; min-width: 3px; background: currentColor; transform-origin: left; animation: cd-grow 0.7s cubic-bezier(0.2, 0.8, 0.2, 1); }
        .cd-stats-status .is-completed { color: var(--cd-status-completed); }
        .cd-stats-status .is-playing { color: var(--cd-status-playing); }
        .cd-stats-status .is-backlog { color: var(--cd-status-backlog); }
        .cd-stats-status .is-abandoned { color: var(--cd-status-abandoned); }
        .cd-status-key { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin-top: 0.8rem; }
        .cd-status-key > span::before { content: '■ '; }
        .cd-status-key .label, .cd-status-key b { color: var(--cd-text-primary); }
        .cd-taste-lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 0 2rem; }
        .cd-taste-lists .cd-sub-panel { margin-top: 0; margin-bottom: 0.8rem; }
        .cd-sub-panel { margin-top: 1rem; }
        .cd-sub-panel h4 { margin: 0 0 0.5rem 0; font-size: 0.85rem; color: var(--cd-accent-cyan); }
        .cd-price-sync-note { margin: 0.8rem 0 0; font-size: 0.85rem; color: var(--cd-text-muted); }
        .cd-panel-note { color: var(--cd-text-muted); margin: 0 0 0.6rem; font-size: 0.85rem; }
        .cd-stat-lead { margin: 0 0 0.8rem; color: var(--cd-text-primary); }
        .cd-stat-lead b { font-size: 1.6rem; color: var(--cd-accent-amber); }
        .cd-stat-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
        .cd-stat-list li {
          display: flex; justify-content: space-between; gap: 1rem;
          border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 0.2rem;
        }
        .cd-stat-list.slim li { font-size: 0.9rem; }
        .cd-stat-list li .label { color: var(--cd-text-primary); min-width: 0; text-align: left; }
        .cd-stat-list li .val { color: var(--cd-accent-amber); font-weight: bold; text-align: right; }
        .cd-taste-count { color: var(--cd-text-muted); font-weight: normal; }
        .cd-stat-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
        .cd-stat-table th { font-size: 0.75rem; font-weight: normal; color: var(--cd-text-muted); }
        .cd-stat-table :is(th, td) { padding: 0.25rem 0 0.25rem 0.5rem; text-align: right; border-bottom: 1px solid rgba(255,255,255,0.05); }
        .cd-stat-table :is(th, td):first-child { padding-left: 0; text-align: left; }
        .cd-stat-table .label { color: var(--cd-text-primary); text-align: left; }
        .cd-stat-table .val { color: var(--cd-accent-amber); font-weight: bold; }
        /* One grid for the whole chart, so every bar starts at the same place and can be compared. */
        .cd-bar-chart { display: grid; grid-template-columns: max-content 1fr max-content max-content; align-items: center; gap: 0.4rem 0; }
        .cd-bar-row { display: contents; }
        .cd-bar-row > :first-child { grid-column: 1; }
        .cd-bar-label { justify-self: start; font-size: 0.85rem; color: var(--cd-text-muted); text-align: left; }
        .cd-bar-track { grid-column: 2; margin: 0 0.5rem; height: 8px; background: rgba(255,255,255,0.05); border: 1px solid var(--cd-border-color); }
        .cd-bar-fill { height: 100%; background: var(--cd-accent-cyan); box-shadow: 0 0 5px var(--cd-accent-cyan-glow); }
        .cd-bar-val { min-width: 3ch; font-size: 0.85rem; text-align: right; color: var(--cd-text-primary); }
        .cd-bar-main { grid-column: 3; }
        .cd-bar-extra { min-width: 4ch; margin-left: 0.5rem; color: var(--cd-text-muted); }
      `}</style>
    </div>
  )
}
