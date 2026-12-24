// How long a game takes, for Click Deck's FETCH LENGTH button. Served by
// api/steam-search.js's `mode=length` (and `mode=hltb`, the name a bundle cached
// before 2026-12-24 still calls).
//
// Source: IGDB (igdb.com, owned by Twitch), through its documented API. Free for
// non-commercial use, 4 requests a second. It needs a Twitch developer app's
// TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in Vercel's environment variables.
//
// History: until 2026-12-24 this scraped HowLongToBeat's private search. The site
// moved that search again, and its robots.txt disallows /api and forbids automated
// extraction without written permission. Don't bring the scrape back.
const TOKEN_URL = 'https://id.twitch.tv/oauth2/token'
const API = 'https://api.igdb.com/v4'
const STEAM_SOURCE = 1 // external_game_source for Steam
const TOKEN_MARGIN_MS = 60 * 1000

let cached = { token: null, until: 0 }

export class LengthNotConfigured extends Error {}

export function forgetToken() {
  cached = { token: null, until: 0 }
}

async function getToken(id, secret) {
  if (cached.token && Date.now() < cached.until) return cached.token
  // In the body, never the URL: a URL ends up in logs.
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }).toString()
  })
  if (!res.ok) throw new Error(`Twitch sign-in returned ${res.status}`)
  const data = await res.json()
  if (!data?.access_token) throw new Error('Twitch sign-in gave no token')
  cached = { token: data.access_token, until: Date.now() + (data.expires_in || 0) * 1000 - TOKEN_MARGIN_MS }
  return cached.token
}

async function query(endpoint, body, retry = true) {
  const id = process.env.TWITCH_CLIENT_ID
  const secret = process.env.TWITCH_CLIENT_SECRET
  if (!id || !secret) throw new LengthNotConfigured('Game lengths need a free Twitch key, which is not set up yet.')
  const token = await getToken(id, secret)
  const res = await fetch(`${API}/${endpoint}`, {
    method: 'POST',
    headers: { 'Client-ID': id, Authorization: `Bearer ${token}`, Accept: 'application/json' },
    body
  })
  if (res.status === 401 && retry) {
    forgetToken()
    return query(endpoint, body, false)
  }
  if (!res.ok) throw new Error(`IGDB returned ${res.status}`)
  const rows = await res.json()
  return Array.isArray(rows) ? rows : []
}

// `normally` is the story with some extras, the same thing the app calls "Main +
// Sides"; `hastily` is the story alone, used when nobody has reported the first.
// Both are in seconds. A game with neither is left out rather than shown as 0.
async function withHours(games) {
  if (games.length === 0) return []
  const ids = games.map(g => g.id).join(',')
  const times = await query('game_time_to_beats', `fields game_id,hastily,normally; where game_id = (${ids}); limit 50;`)
  const byGame = new Map(times.map(t => [t.game_id, t]))
  return games
    .map(g => {
      const t = byGame.get(g.id)
      const seconds = t?.normally > 0 ? t.normally : t?.hastily
      return seconds > 0 ? { id: g.id, name: g.name, hours: Math.round((seconds / 3600) * 10) / 10 } : null
    })
    .filter(Boolean)
}

const validGames = (list) => list.filter(g => g && Number.isInteger(g.id) && g.name)

/** `{ id, name, hours }` hits: the game with this Steam App ID if IGDB has a time for it, else a title search. */
export async function searchLengths({ term, appId }) {
  const steamId = parseInt(appId, 10)
  if (Number.isInteger(steamId) && steamId > 0) {
    const links = await query('external_games', `fields game.name; where external_game_source = ${STEAM_SOURCE} & uid = "${steamId}"; limit 5;`)
    const items = await withHours(validGames(links.map(l => l.game)))
    if (items.length > 0) return items
  }
  // Quotes and backslashes would end the search string early.
  const words = String(term || '').replace(/["\\;]/g, ' ').trim()
  if (!words) return []
  return withHours(validGames(await query('games', `search "${words}"; fields name; limit 20;`)))
}
