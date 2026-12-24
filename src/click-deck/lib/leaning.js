// What you want more or less of now, said outright. Your ratings can't show it:
// a game you loved twenty years ago counts the same as one from last week.
//
// It works on a game's odds in the taste-based random pick, not on its score.
// Backlog scores sit so close together that a small change to one threw good
// games to the bottom (The Dig, for its puzzles), while a share of its odds is a
// limit by design. Wanting something outweighs being tired of something, so a
// game with both is only lifted.
const KEY = 'cd_leaning'
export const MORE_ODDS = 2
export const LESS_ODDS = 0.75

// { tag: 'more' | 'less' }, kept on this device like the other Click Deck settings.
export function readLeaning() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || '{}')
    return Object.fromEntries(Object.entries(kept || {}).filter(([, way]) => way === 'more' || way === 'less'))
  } catch {
    return {}
  }
}

export const saveLeaning = (leaning) => localStorage.setItem(KEY, JSON.stringify(leaning))

// One tap: more, then less, then back to neither.
export function nextLeaning(leaning, tag) {
  const { [tag]: way, ...rest } = leaning
  if (way === 'less') return rest
  return { ...rest, [tag]: way === 'more' ? 'less' : 'more' }
}

export function leaningOdds(game, leaning = {}) {
  const ways = (game.tags || []).map(tag => leaning[tag])
  if (ways.includes('more')) return MORE_ODDS
  return ways.includes('less') ? LESS_ODDS : 1
}
