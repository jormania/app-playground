// The numbers behind Stats. Pure, and given the active collection only (App.jsx
// leaves out Coming Soon and Ignored games before it gets here).
import { verdictOf } from './randomWeighting'
import { abandonReasonOf, judgedTags, ABANDON_REASONS } from './abandonReason'
import { LENGTH_BUCKETS, lengthBucketOf } from './lengthBuckets'
import { hasReviewData, steamReviewScore } from './steamReviews'
import { localToday, countUndatedCompleted } from './completionTracking'
import { isPlayNext } from './playNext'
import { TYPE_TAGS } from './tags'

export const STATUSES = ['Completed', 'Playing', 'Backlog', 'Abandoned']

// An average over fewer ratings than this isn't shown at all.
export const MIN_RATED = 2
// A game with fewer reviews has no Steam opinion worth disagreeing with.
const MIN_REVIEWS = 50
// This far apart, out of 100, before it counts as disagreeing.
const DISAGREE = 10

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
  return {
    count: backlog.length,
    hours,
    years: hours / 365,
    unknown: backlog.filter(g => g.lengthHours == null).length,
    buckets: Object.keys(LENGTH_BUCKETS).map(name => {
      const some = backlog.filter(g => lengthBucketOf(g.lengthHours) === name)
      return { name, label: LENGTH_BUCKETS[name].label, count: some.length, hours: Math.round(sum(some, g => g.lengthHours)) }
    }),
    evening: backlog.filter(g => lengthBucketOf(g.lengthHours) === 'Short' && hasReviewData(g))
      .sort((a, b) => steamReviewScore(b) - steamReviewScore(a)).slice(0, 3)
  }
}

const BANDS = [['95% and up', 95, 101], ['90–94%', 90, 95], ['80–89%', 80, 90], ['Under 80%', 0, 80]]

// How far Steam's opinion predicts yours, and where it doesn't.
export function steamStats(games) {
  const both = rated(games).filter(hasReviewData)
  const gap = (g) => g.rating * 20 - g.steamReviewPercent
  const known = both.filter(g => g.steamReviewCount >= MIN_REVIEWS)
  return {
    count: both.length,
    bands: BANDS.map(([label, from, to]) => {
      const some = both.filter(g => g.steamReviewPercent >= from && g.steamReviewPercent < to)
      return { label, count: some.length, rating: some.length >= MIN_RATED ? average(some.map(g => g.rating)) : null }
    }),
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
    return { decade: Number(decade), count: some.length, rating: judged.length >= MIN_RATED ? average(judged.map(g => g.rating)) : null }
  })
}

// Each way of playing: how you rate it, and how much of it is waiting. A reason
// for abandoning counts here only against the type it is about, as in the taste scores.
export function typeStats(games) {
  return Object.keys(TYPE_TAGS).map(tag => {
    const some = games.filter(g => g.tags?.includes(tag))
    const judged = rated(some).filter(g => judgedTags(g).includes(tag))
    return {
      tag, rated: judged.length, waiting: withStatus(some, 'Backlog').length,
      rating: judged.length >= MIN_RATED ? average(judged.map(g => g.rating)) : null
    }
  }).filter(t => t.waiting + t.rated > 0)
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.waiting - a.waiting)
}

// The backlog at today's Steam prices. The app doesn't know which games you own.
export function moneyStats(games) {
  const priced = withStatus(games, 'Backlog').filter(g => g.price != null)
  const now = sum(priced, g => g.price)
  const full = sum(priced, g => Math.max(g.initialPrice || 0, g.price))
  const synced = games.map(g => g.priceUpdatedAt).filter(Boolean).map(d => new Date(d).getTime())
  return {
    now, full, off: full > 0 ? Math.round((1 - now / full) * 100) : 0,
    onSale: priced.filter(g => g.discountPercent > 0).length,
    free: priced.filter(g => g.price === 0).length,
    playNext: sum(priced.filter(isPlayNext), g => g.price),
    lastSync: synced.length ? new Date(Math.max(...synced)) : null
  }
}

export function finishedStats(games, now = new Date()) {
  const dated = withStatus(games, 'Completed').filter(g => g.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  const today = localToday(now)
  const since = (prefix) => dated.filter(g => g.completedAt.startsWith(prefix)).length
  return { latest: dated.slice(0, 5), month: since(today.slice(0, 7)), year: since(today.slice(0, 4)), undated: countUndatedCompleted(games) }
}
