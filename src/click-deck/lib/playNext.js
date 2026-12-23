// Play Next: the hand-picked shortlist to choose the next game from.
// A pool to consider, not a queue, so it has no order.
//
// Not the Watchlist Watchlist, which tracks unreleased titles. The two share no
// data, and an unreleased game can't be on this list.
//
// One Notion checkbox, `Play Next`. Like every later property it reads as
// `undefined` when the database lacks it.
//
// Pure logic, apart from mcp-connector.js for the same reason as
// releaseStatus.js: the App tests mock that whole module.
import { isActiveCollectionGame } from './releaseStatus'

// Past this it stops being a short list. A nudge, never a block.
export const PLAY_NEXT_COMFORTABLE = 10

const BLOCKED_STATUSES = new Set(['Playing', 'Abandoned'])

// Why a game can't be on the list, or null when it can. A Completed game can:
// that is a replay.
export function playNextBlock(game) {
  if (BLOCKED_STATUSES.has(game?.status)) return `it is ${game.status}`
  if (!isActiveCollectionGame(game)) return 'it is not released yet'
  return null
}

// Reads through the rule, so a contradiction ticked straight into Notion
// (Playing and Play Next) never shows as listed anywhere in the app.
export const isPlayNext = (game) => game?.playNext === true && !playNextBlock(game)

// Whether a status change takes the tick off. Only a move to Backlog keeps
// it: starting, finishing or abandoning a game ends its candidacy. A tick
// that was hidden by the rule above goes too, rather than coming back to life.
export function losesPlayNext(game, nextStatus) {
  if (!game?.playNext || nextStatus === game.status) return false
  return !(isPlayNext(game) && nextStatus === 'Backlog')
}
