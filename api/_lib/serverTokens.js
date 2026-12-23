// Do the Notion tokens kept on Vercel still work? Asked by the Cabinet through GET /api/notion?mode=server-tokens.
//
// Three jobs run with no browser open, so they can't use the token saved in one. When theirs is old or
// missing, the only sign used to be an email or a price update that didn't come. Each answer is one word
// and whether it is the same token as the caller's: never a token, a part of one, or a database id.
import { createHash, timingSafeEqual } from 'node:crypto'
import { NOTION_BASE } from '../_shared.js'
import { DEFAULT_VENUES_DB_ID } from './marquee/venuesDb.js'

const JOBS = [
  { id: 'wanderlist', token: 'WANDERLIST_NOTION_TOKEN', db: 'WANDERLIST_DB_ID' },
  { id: 'click-deck', token: 'CLICKDECK_NOTION_TOKEN', db: 'CLICKDECK_DB_ID' },
  { id: 'marquee', token: 'MARQUEE_NOTION_TOKEN', db: 'MARQUEE_VENUES_DB_ID', fallback: DEFAULT_VENUES_DB_ID },
]

const digest = (s) => createHash('sha256').update(s).digest()
const same = (a, b) => Boolean(a && b) && timingSafeEqual(digest(a), digest(b))

/** ok · missing (not on Vercel) · refused (Notion doesn't know the token) · closed (it can't open the database) · unknown (Notion didn't answer). */
async function stateOf(token, db) {
  if (!token || !db) return 'missing'
  try {
    const res = await fetch(`${NOTION_BASE}databases/${encodeURIComponent(db)}`, {
      headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28' },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) return 'ok'
    if (res.status === 401) return 'refused'
    return [400, 403, 404].includes(res.status) ? 'closed' : 'unknown'
  } catch { return 'unknown' }
}

export function checkServerTokens(callersToken, env = process.env) {
  return Promise.all(JOBS.map(async ({ id, token, db, fallback }) => ({
    id,
    state: await stateOf(env[token], env[db] || fallback),
    same: same(env[token], callersToken),
  })))
}
