// "More like this" on a game's page. Two games are alike by the tags they
// share, and a rare tag says more than a common one: sharing Lovecraftian
// counts for far more than sharing Point & Click, which most of the
// collection has.
import { isActiveCollectionGame } from './releaseStatus'

const MIN_SHARED = 2

// `candidates` by likeness to `game`, best first, each with the tags they share
// (rarest first). `pool` says how rare a tag is.
export function rankByLikeness(game, candidates, pool) {
  const counts = {}
  pool.forEach(g => (g.tags || []).forEach(t => { counts[t] = (counts[t] || 0) + 1 }))
  const weight = (t) => Math.log((pool.length + 1) / (counts[t] || 1))
  const size = (tags) => Math.sqrt(tags.reduce((sum, t) => sum + weight(t) ** 2, 0)) || 1
  const mine = game.tags || []
  return candidates
    .map(g => {
      const shared = mine.filter(t => (g.tags || []).includes(t)).sort((a, b) => weight(b) - weight(a))
      return { game: g, shared, score: shared.reduce((sum, t) => sum + weight(t) ** 2, 0) / (size(mine) * size(g.tags || [])) }
    })
    .filter(m => m.shared.length >= MIN_SHARED)
    .sort((a, b) => b.score - a.score || a.game.title.localeCompare(b.game.title))
}

// The closest games, best first, each with the tags it shares (rarest first).
// Its developer's other games are left out: the page lists those separately.
export function similarGames(game, games, limit = 6) {
  const pool = games.filter(isActiveCollectionGame)
  const others = pool.filter(g => g.id !== game.id && !(game.developer && g.developer === game.developer))
  return rankByLikeness(game, others, pool).slice(0, limit)
}

// The developer's other games in the collection, oldest first.
export const moreByDeveloper = (game, games) => (game.developer
  ? games.filter(g => g.id !== game.id && g.developer === game.developer && isActiveCollectionGame(g)).sort((a, b) => a.year - b.year)
  : [])
