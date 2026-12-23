// The Collection's [FILTERS]: what each one offers and what it lets through.
// Pure, so the count on the button, the summary line and the list can't disagree.
import { readReleaseStatus } from './releaseStatus'
import { TAG_MIN, TAG_MAX } from './tags'
import { isCompletedWithinDays, COMPLETION_WINDOWS } from './completionTracking'
import { isInLengthBucket, LENGTH_BUCKETS } from './lengthBuckets'
import { isInReviewBucket, REVIEW_BUCKETS } from './steamReviews'

const ANY = 'Any'
const UNDER = `Under ${TAG_MIN}`
const OVER = `Over ${TAG_MAX}`
const decadeStart = (label) => { const n = parseInt(label); return n >= 80 ? 1900 + n : 2000 + n }
export const eraOf = (year) => `${String(Math.floor(year / 10) * 10).slice(2)}s`

export const FILTERS = [
  { key: 'era', label: 'ERA', options: ['80s', '90s', '00s', '10s', '20s'],
    test: (g, v) => Boolean(g.year) && g.year >= decadeStart(v) && g.year < decadeStart(v) + 10 },
  { key: 'length', label: 'LENGTH', options: Object.keys(LENGTH_BUCKETS), test: isInLengthBucket },
  { key: 'rating', label: 'RATING', options: ['5★', '4★', '3★', '2★', '1★'], test: (g, v) => g.rating === parseInt(v) },
  { key: 'steam', label: 'STEAM', options: Object.keys(REVIEW_BUCKETS), test: isInReviewBucket },
  { key: 'price', label: 'PRICE', options: ['Free', '<$10', '$10-$30', '$30+'],
    test: (g, v) => {
      if (g.price == null) return false
      if (v === 'Free') return g.price === 0
      if (v === '<$10') return g.price < 10
      return v === '$30+' ? g.price >= 30 : g.price >= 10 && g.price <= 30
    } },
  { key: 'completed', label: 'COMPLETED', options: Object.keys(COMPLETION_WINDOWS),
    test: (g, v) => isCompletedWithinDays(g, COMPLETION_WINDOWS[v]) },
  // Entries outside the tag policy. An unreleased game has no tags by design.
  { key: 'tagCount', label: 'TAG COUNT', options: [UNDER, OVER],
    test: (g, v) => readReleaseStatus(g) !== 'Coming Soon' && (v === UNDER ? (g.tags?.length || 0) < TAG_MIN : (g.tags?.length || 0) > TAG_MAX) },
  // The Watchlist is the home of anything unreleased, so it is left out until asked for.
  { key: 'release', label: 'RELEASE', options: ['Released', 'Coming Soon'], initial: 'Released', test: (g, v) => readReleaseStatus(g) === v }
]

export const NO_FILTERS = Object.fromEntries(FILTERS.map(f => [f.key, f.initial || ANY]))
export { ANY }

export const applyFilters = (games, values) =>
  games.filter(g => FILTERS.every(f => values[f.key] === ANY || f.test(g, values[f.key])))

// Those changed from how the Collection opens, as "ERA: 90s".
export const activeFilters = (values) =>
  FILTERS.filter(f => values[f.key] !== NO_FILTERS[f.key]).map(f => ({ key: f.key, text: `${f.label}: ${values[f.key]}` }))
