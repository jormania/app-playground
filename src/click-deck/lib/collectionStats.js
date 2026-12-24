// The numbers behind Stats. Pure, and given the active collection only (App.jsx
// leaves out Coming Soon and Ignored games before it gets here).
import { verdictOf, judgedGames, computeWeights, COLD_START_MIN_RATED } from './randomWeighting'
import { expectationsFor } from './expectations'
import { abandonReasonOf, judgedTags, ABANDON_REASONS } from './abandonReason'
import { LENGTH_BUCKETS, lengthBucketOf } from './lengthBuckets'
import { hasReviewData, steamReviewScore } from './steamReviews'
import { isCompletedWithinDays, countUndatedCompleted, COMPLETION_WINDOWS } from './completionTracking'
import { isPlayNext } from './playNext'
import { TYPE_TAGS } from './tags'

export const STATUSES = ['Completed', 'Playing', 'Backlog', 'Abandoned']

// An average over fewer ratings than this isn't shown at all.
export const MIN_RATED = 2
// A game with fewer reviews has no Steam opinion worth disagreeing with.
const MIN_REVIEWS = 50
// Stars away from your usual at that Steam score before it counts as disagreeing.
const DISAGREE = 1
const EVENING_HOURS = 3
const MATCH_STEAM = 80

const sum = (list, of) => list.reduce((total, item) => total + (of(item) || 0), 0)
const average = (list) => (list.length ? sum(list, n => n) / list.length : null)
const withStatus = (games, status) => games.filter(g => g.status === status)
// Your rating, unless you dropped the game at the wrong moment, which judges nothing.
const rated = (games) => games.filter(g => g.rating && verdictOf(g) !== null)

export function statusStats(games) {
  const counts = Object.fromEntries(STATUSES.map(s => [s, withStatus(games, s).length]))
  const settled = counts.Completed + counts.Abandoned
  return { counts, total: games.length, seenThrough: settled ? Math.round(counts.Completed / settled * 100) : null }
}

// What is still ahead, by length, and the best-reviewed games that fit an evening.
export function backlogStats(games) {
  const backlog = withStatus(games, 'Backlog')
  const hours = Math.round(sum(backlog, g => g.lengthHours))
  const next = games.filter(isPlayNext)
  return {
    count: backlog.length,
    hours,
    years: hours / 365,
    next: { count: next.length, hours: Math.round(sum(next, g => g.lengthHours)) },
    unknown: backlog.filter(g => g.lengthHours == null).length,
    buckets: Object.keys(LENGTH_BUCKETS).map(name => {
      const some = backlog.filter(g => lengthBucketOf(g.lengthHours) === name)
      return { name, label: LENGTH_BUCKETS[name].label, count: some.length, hours: Math.round(sum(some, g => g.lengthHours)) }
    }),
    evening: backlog.filter(g => g.lengthHours > 0 && g.lengthHours <= EVENING_HOURS && hasReviewData(g))
      .sort((a, b) => steamReviewScore(b) - steamReviewScore(a)).slice(0, 3)
  }
}

// The backlog games most like what you rate highly: the order the random pick
// favours, by its own odds. A game closer to one you dropped than to any you
// loved is left out, since its page warns about it, and so is one Steam scores
// under 80%: likeness says what a game is about, not whether it is any good.
export function bestMatches(games, leaning) {
  const judged = judgedGames(games)
  if (judged.length < COLD_START_MIN_RATED) return []
  const backlog = withStatus(games, 'Backlog')
  const weights = computeWeights(backlog, 'taste', { judgedGames: judged, leaning })
  const ranked = backlog.map((game, i) => ({ game, weight: weights[i] })).sort((a, b) => b.weight - a.weight)
  const picks = []
  for (const { game } of ranked) {
    if (picks.length === 5) break
    if (hasReviewData(game) && game.steamReviewPercent < MATCH_STEAM) continue
    if (!expectationsFor(game, games).some(e => e.isWarning)) picks.push(game)
  }
  return picks
}

// How games of each length go for you: what you finish, what you drop.
export function lengthStats(games) {
  return Object.keys(LENGTH_BUCKETS).map(name => {
    const some = games.filter(g => lengthBucketOf(g.lengthHours) === name)
    const judged = rated(some)
    return {
      name, label: LENGTH_BUCKETS[name].label, finished: withStatus(some, 'Completed').length, dropped: withStatus(some, 'Abandoned').length,
      rating: judged.length >= MIN_RATED ? average(judged.map(g => g.rating)) : null
    }
  }).filter(l => l.finished + l.dropped > 0)
}

const BANDS = [['95% and up', 95, 101], ['90–94%', 90, 95], ['80–89%', 80, 90], ['Under 80%', 0, 80]]

// How far Steam's opinion predicts yours, and where it doesn't. A disagreement is
// measured from what you usually give games Steam scores alike: five stars are not
// a percentage, and ×20 made nearly every game look underrated.
export function steamStats(games) {
  const both = rated(games).filter(hasReviewData)
  const known = both.filter(g => g.steamReviewCount >= MIN_REVIEWS)
  const bandOf = (g) => BANDS.findIndex(([, from, to]) => g.steamReviewPercent >= from && g.steamReviewPercent < to)
  const bands = BANDS.map(([label], i) => {
    const some = both.filter(g => bandOf(g) === i)
    return { label, count: some.length, rating: some.length >= MIN_RATED ? average(some.map(g => g.rating)) : null }
  })
  const gap = (g) => g.rating - (bands[bandOf(g)]?.rating ?? g.rating)
  return {
    count: both.length,
    bands,
    higher: known.filter(g => gap(g) >= DISAGREE).sort((a, b) => gap(b) - gap(a)).slice(0, 3),
    lower: known.filter(g => gap(g) <= -DISAGREE).sort((a, b) => gap(a) - gap(b)).slice(0, 3)
  }
}

// Stars count every rating, like the Collection's filter they lead to.
export function verdictStats(games) {
  const dropped = withStatus(games, 'Abandoned')
  return {
    average: average(games.filter(g => g.rating).map(g => g.rating)),
    stars: [5, 4, 3, 2, 1].map(star => ({ star, count: games.filter(g => g.rating === star).length })),
    dropped: dropped.length,
    reasons: ABANDON_REASONS.map(reason => ({ reason, count: dropped.filter(g => abandonReasonOf(g) === reason).length }))
      .filter(r => r.count > 0).sort((a, b) => b.count - a.count)
  }
}

export function decadeStats(games) {
  const byDecade = {}
  games.filter(g => g.year).forEach(g => { (byDecade[Math.floor(g.year / 10) * 10] ||= []).push(g) })
  return Object.entries(byDecade).map(([decade, some]) => {
    const judged = rated(some)
    return { decade: Number(decade), count: some.length, rated: judged.length, rating: judged.length >= MIN_RATED ? average(judged.map(g => g.rating)) : null }
  })
}

// Each way of playing: how you rate it, and how much of it is waiting. Judged as in
// the taste scores (an unrated abandoned game is two stars, a reason counts only
// against the type it is about), so the two panels show the same number for a tag.
export function typeStats(games) {
  return Object.keys(TYPE_TAGS).map(tag => {
    const some = games.filter(g => g.tags?.includes(tag))
    const judged = judgedGames(some).filter(g => judgedTags(g).includes(tag))
    return {
      tag, rated: judged.length, waiting: withStatus(some, 'Backlog').length,
      rating: judged.length >= MIN_RATED ? average(judged.map(verdictOf)) : null
    }
  }).filter(t => t.waiting + t.rated > 0)
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.waiting - a.waiting)
}

// The backlog at today's Steam prices. The app doesn't know which games you own.
export function moneyStats(games) {
  const backlog = withStatus(games, 'Backlog')
  const priced = backlog.filter(g => g.price != null)
  const now = sum(priced, g => g.price)
  const full = sum(priced, g => Math.max(g.initialPrice || 0, g.price))
  const synced = games.map(g => g.priceUpdatedAt).filter(Boolean).map(d => new Date(d).getTime())
  return {
    now, full, off: full > 0 ? Math.round((1 - now / full) * 100) : 0,
    onSale: priced.filter(g => g.discountPercent > 0).length,
    free: priced.filter(g => g.price === 0).length,
    unpriced: backlog.length - priced.length,
    playNext: sum(priced.filter(isPlayNext), g => g.price),
    lastSync: synced.length ? new Date(Math.max(...synced)) : null
  }
}

export function finishedStats(games, now = Date.now()) {
  const dated = withStatus(games, 'Completed').filter(g => g.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  const within = (window) => dated.filter(g => isCompletedWithinDays(g, COMPLETION_WINDOWS[window], now)).length
  return { latest: dated.slice(0, 5), month: within('1mo'), year: within('12mo'), undated: countUndatedCompleted(games) }
}
