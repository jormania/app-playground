// The last collection Notion sent, kept on this device so the app opens at once
// and still shows your games with no connection. It is a copy to read: changes
// go to Notion, and fail with a message when it can't be reached.
//
// Tied to the database it came from, so connecting to another one never shows
// the first one's games.
const KEY = 'cd_games_copy'

export function readGamesCopy(dbId = localStorage.getItem('cd_notion_db')) {
  if (!dbId) return null
  try {
    const copy = JSON.parse(localStorage.getItem(KEY) || 'null')
    return copy?.dbId === dbId && Array.isArray(copy.games) ? { games: copy.games, at: new Date(copy.at) } : null
  } catch {
    return null
  }
}

// `at` is when Notion was last read, not when the copy was written: a change
// made here updates the copy but doesn't make the rest of it newer.
export function saveGamesCopy(games, at, dbId = localStorage.getItem('cd_notion_db')) {
  if (!dbId || !at) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ dbId, at: at.toISOString(), games }))
  } catch {
    // Storage full or blocked: an old copy is worse than none.
    clearGamesCopy()
  }
}

export function clearGamesCopy() {
  try { localStorage.removeItem(KEY) } catch { /* blocked storage: nothing to clear */ }
}
