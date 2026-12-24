// Why you gave a game up, and what follows from it. Optional: one tap on the
// card, or a choice in the Editor.
//
// Two Notion properties: `Abandon Reason` (select) and `Abandoned At` (date).
// Like every later property they read as `undefined` when the database lacks
// them. Pure logic, apart from mcp-connector.js for the same reason as
// releaseStatus.js: the App tests mock that whole module.
import { TAG_GROUPS } from './tags'
import { localToday } from './completionTracking'
import { isActiveCollectionGame } from './releaseStatus'

// Worldbuilding is left out: a story can lose you in a world you liked.
const STORY_TAGS = ['Genre', 'Setting', 'Themes', 'Tone'].flatMap(group => Object.keys(TAG_GROUPS[group]))
  .filter(tag => tag !== 'Worldbuilding')

// Each reason, with the tags it speaks against. The rest of the game's tags are
// left out of it: a game that was too hard says nothing about hand-drawn ones.
// No tag says a game is slow, so that one lands mostly on the developer.
export const BLAMES = {
  'Too slow': ['Walking Simulator'],
  'Too hard': ['Puzzle-Heavy', 'Deduction', 'Text Parser'],
  'Too much text': ['Text-Heavy', 'Interactive Fiction'],
  'Story lost me': STORY_TAGS,
  'Wrong moment': []
}
export const WRONG_MOMENT = 'Wrong moment'
export const ABANDON_REASONS = Object.keys(BLAMES)

// Reads through the status, so a reason left on a game you went back to never counts.
export const abandonReasonOf = (game) =>
  (game?.status === 'Abandoned' && ABANDON_REASONS.includes(game.abandonReason) ? game.abandonReason : null)

// The tags your verdict on this game speaks for: all of them, unless you said
// why you stopped.
export function judgedTags(game) {
  const reason = abandonReasonOf(game)
  return (game.tags || []).filter(tag => !reason || BLAMES[reason].includes(tag))
}

// What a change of status does to the two fields: giving up is dated, and going
// back to a game (or finishing it) clears both. Nothing when neither applies.
export function abandonChange(previousStatus, nextStatus, now = new Date()) {
  if (previousStatus === nextStatus) return null
  if (nextStatus === 'Abandoned') return { abandonedAt: localToday(now) }
  if (previousStatus === 'Abandoned') return { abandonReason: null, abandonedAt: null }
  return null
}

// A game given up before the date was kept is dated when you say why, so its
// second chance has something to count from.
export const withReason = (game, reason, now = new Date()) => ({
  ...game, abandonReason: reason || null, abandonedAt: game.abandonedAt || (reason ? localToday(now) : null)
})

export const SECOND_CHANCE_MONTHS = 6

// Games dropped at the wrong moment, long enough ago to look at again. Oldest first.
export function secondChances(games, now = new Date()) {
  const cutoff = new Date(now.getFullYear(), now.getMonth() - SECOND_CHANCE_MONTHS, now.getDate())
  const before = localToday(cutoff)
  return games
    .filter(g => abandonReasonOf(g) === WRONG_MOMENT && isActiveCollectionGame(g) && g.abandonedAt && g.abandonedAt.slice(0, 10) <= before)
    .sort((a, b) => a.abandonedAt.localeCompare(b.abandonedAt))
}
