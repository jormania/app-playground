// The /api/notion relay call, shared.
//
// The browser can't call api.notion.com directly (no CORS), so every app that
// talks to Notion POSTs through this site's same-origin relay with the BYO token
// the caller supplies. Twelve app clients had written out the same fetch; this is
// that fetch, and nothing else — each app's own notionClient keeps its database
// ids, its mappers and its createNotionClient shape (R-003).
//
// Deliberately no new serverless function: Vercel Hobby caps this repo at 12
// across all apps and it is already at 12. See CLAUDE.md.

export const PROXY_URL = '/api/notion'
/** A call a phone lost while it slept never answers, and whoever waits for it waits for ever. Longer than the relay itself can take. */
const WAIT_MS = 75_000

/**
 * POST one Notion API call through the relay and return its parsed body.
 *
 * `version` is optional and omitted from the payload when absent, which is why
 * the clients that passed it and the clients that didn't can share this: an
 * undefined value never reaches the JSON.
 *
 * Throws an `Error` carrying Notion's own `message` when the relay reports a
 * failure, falling back to `error` and then to the status code — a non-JSON
 * error body reads as an empty object rather than throwing on the parse.
 */
export async function notionProxy(
  token: string,
  path: string,
  method: string,
  body?: unknown,
  version?: string
): Promise<Record<string, unknown>> {
  const res = await fetch(PROXY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-notion-token': token },
    body: JSON.stringify({ path, method, body, version }),
    signal: AbortSignal.timeout?.(WAIT_MS),
  })
  let data: Record<string, unknown> = {}
  try { data = await res.json() } catch { /* non-JSON error body */ }
  if (!res.ok) {
    const msg = data?.message || data?.error || `Notion request failed (${res.status})`
    // The status (and Notion's Retry-After, in seconds) ride on the error, so a caller can tell
    // "slow down" and "try again" from "this is wrong". Additive: the message is unchanged.
    const retry = Number(res.headers?.get?.('retry-after'))
    throw Object.assign(new Error(String(msg)), { status: res.status, ...(Number.isFinite(retry) && retry > 0 ? { retryAfter: retry } : {}) }) as NotionError
  }
  return data
}

/** What `notionProxy` throws when the relay answers with an error. A network failure throws fetch's own error, with no status. */
export interface NotionError extends Error {
  status?: number
  /** Seconds, when Notion said how long to wait. */
  retryAfter?: number
}
