import { steamReviewScore } from './steamReviews'
import { leaningOdds } from './leaning'
import { abandonReasonOf, judgedTags, WRONG_MOMENT } from './abandonReason'

// Below this many judged games, any affinity computed from them is really just
// noise — fall back to a uniform roll entirely rather than let two or three
// ratings pretend to know your taste. Exported so the random pick's badge text
// can tell "favoring your taste" from "still cold-starting" without
// duplicating the threshold.
export const COLD_START_MIN_RATED = 3

// ~2:1 — tag affinity carries roughly twice the weight of studio affinity in
// the blended taste score, per the locked R2 design decision.
const TAG_WEIGHT = 2
const STUDIO_WEIGHT = 1

// Giving up on a game is a verdict even when it was never rated. Two stars, not
// one: it wasn't for you, which is milder than a game you finished and hated.
export const ABANDONED_VERDICT = 2

// Every average starts as if you had already given this many games your own
// usual rating. One five-star game then nudges a tag up a little, and ten move
// it most of the way. Without it a single rating counted as much as ten.
const PRIOR_GAMES = 3

// What you thought of a game, or null when you haven't judged it. One dropped at
// the wrong moment hasn't been judged, whatever rating it was left with.
export const verdictOf = (game) => (abandonReasonOf(game) === WRONG_MOMENT
  ? null
  : game?.rating || (game?.status === 'Abandoned' ? ABANDONED_VERDICT : null))
export const judgedGames = (games) => (games || []).filter(g => verdictOf(g) !== null)

function affinityBy(games, keysOf) {
  const judged = judgedGames(games)
  const usual = judged.length ? judged.reduce((sum, g) => sum + verdictOf(g), 0) / judged.length : 3
  const sums = {}
  judged.forEach(g => keysOf(g).forEach(key => {
    if (!sums[key]) sums[key] = { sum: 0, count: 0 }
    sums[key].sum += verdictOf(g)
    sums[key].count += 1
  }))
  const affinity = {}
  Object.entries(sums).forEach(([key, { sum, count }]) => {
    affinity[key] = { score: (sum + usual * PRIOR_GAMES) / (count + PRIOR_GAMES), mean: sum / count, count }
  })
  return { usual, affinity }
}

// How you tend to like each tag / developer: { usual, affinity: { name: { score, mean, count } } }.
// `mean` is the plain average, for showing; `score` is the cautious one, for ranking.
// The Stats screen shows the same numbers the roll uses.
export const computeTagAffinity = (games) => affinityBy(games, judgedTags)
export const computeStudioAffinity = (games) => affinityBy(games, g => (g.developer ? [g.developer] : []))

// A candidate's blended taste score: the average affinity across its own tags,
// blended ~2:1 with its developer's. Anything you have no history with sits at
// your usual rating, so an unknown is neither favored nor penalized.
function tasteScore(game, tags, studios) {
  const tagScores = (game.tags || []).map(t => tags.affinity[t]?.score ?? tags.usual)
  const tagScore = tagScores.length > 0 ? tagScores.reduce((a, b) => a + b, 0) / tagScores.length : tags.usual
  const studioScore = studios.affinity[game.developer]?.score ?? studios.usual
  return (TAG_WEIGHT * tagScore + STUDIO_WEIGHT * studioScore) / (TAG_WEIGHT + STUDIO_WEIGHT)
}

// Weighted selection for the Random Game roll. Rank-based: sort the candidates by
// the favored dimension, then give the most-favored entry a weight of N (the pool
// size), decreasing to 1 for the least-favored — so bias scales gracefully with
// however many backlog games there are, without needing a fixed weight constant.
// `context.judgedGames` is only read by 'taste' mode — the games you have rated or
// abandoned, to build tag/studio affinity from, which is necessarily a different (usually larger,
// mostly-Completed) pool than `games` itself (the Backlog candidates being ranked).
export function computeWeights(games, mode, context = {}) {
  const n = games.length
  if (mode === 'oldest') {
    const rankedIds = [...games]
      .sort((a, b) => new Date(a.createdTime || 0) - new Date(b.createdTime || 0))
      .map(g => g.id)
    return games.map(g => n - rankedIds.indexOf(g.id))
  }
  if (mode === 'cheapest') {
    // Games with no known price are treated as most expensive (least favored),
    // rather than excluded, so they can still come up.
    const rankedIds = [...games]
      .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
      .map(g => g.id)
    return games.map(g => n - rankedIds.indexOf(g.id))
  }
  if (mode === 'acclaimed') {
    // Confidence-adjusted (Wilson lower bound), not raw percentage — see
    // steamReviews.js's steamReviewScore comment for why. A candidate with
    // no Steam review data ranks least-favored, same "missing is worst, not
    // excluded" rule as 'cheapest' above. When NO candidate has review data
    // at all (e.g. right after shipping, before the first nightly cron
    // pass), every score ties at the same fallback value, and the stable
    // sort just preserves array order — an arbitrary positional bias, not
    // a meaningful ranking (same latent characteristic 'cheapest'/'oldest'
    // already have for exact ties, not something new here). RandomGameModal's
    // badge flags this state explicitly rather than implying real signal.
    const rankedIds = [...games]
      .sort((a, b) => (steamReviewScore(b) ?? -1) - (steamReviewScore(a) ?? -1))
      .map(g => g.id)
    return games.map(g => n - rankedIds.indexOf(g.id))
  }
  if (mode === 'taste') {
    const judged = judgedGames(context.judgedGames)
    // What you said you want now scales a game's odds; see leaning.js.
    const leant = (weights) => weights.map((weight, i) => weight * leaningOdds(games[i], context.leaning))
    if (judged.length < COLD_START_MIN_RATED) return leant(games.map(() => 1))
    const tags = computeTagAffinity(judged)
    const studios = computeStudioAffinity(judged)
    const scores = games.map(g => tasteScore(g, tags, studios))
    // One, plus one for each candidate it beats, so equal scores weigh the same
    // instead of whichever came first in the list winning.
    return leant(scores.map(score => 1 + scores.filter(other => other < score - 1e-9).length))
  }
  return games.map(() => 1)
}

// randomFn is injectable so tests can drive selection deterministically instead
// of relying on Math.random.
export function pickWeightedGame(games, mode = 'uniform', randomFn = Math.random, context = {}) {
  if (!games || games.length === 0) return null
  const weights = computeWeights(games, mode, context)
  const total = weights.reduce((a, b) => a + b, 0)
  let r = randomFn() * total
  for (let i = 0; i < games.length; i++) {
    r -= weights[i]
    if (r < 0) return games[i]
  }
  return games[games.length - 1]
}

export const RANDOM_WEIGHT_MODES = ['uniform', 'oldest', 'cheapest', 'taste', 'acclaimed']
