// Turns a failed Notion call into something a person can act on.
//
// fetchNotion (mcp-connector.js) attaches what the response actually said —
// the HTTP status and Notion's own machine-readable `code` — to the Error it
// throws. This module reads only that evidence; where there is none (a fetch
// that never reached the proxy), it says so rather than guessing at a cause.
//
// Notion's documented error codes: unauthorized (bad/revoked token),
// restricted_resource (integration lacks a capability), object_not_found
// (wrong id, or the database isn't shared with the integration — Notion
// deliberately reports both the same way), rate_limited, validation_error
// (usually a property name/type the database doesn't have), conflict_error,
// internal_server_error / service_unavailable / gateway_timeout.

export function classifyNotionError(err) {
  if (!err) return 'unknown'
  if (err.kind) return err.kind
  const status = err.status
  const code = err.code
  if (err.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 'offline'
  if (err.network) return 'network'
  if (code === 'unauthorized' || status === 401) return 'auth'
  if (code === 'restricted_resource' || status === 403) return 'permission'
  if (code === 'object_not_found' || status === 404) return 'not_found'
  if (code === 'rate_limited' || status === 429) return 'rate_limited'
  if (code === 'validation_error' || status === 400) return 'validation'
  if (code === 'conflict_error' || status === 409) return 'conflict'
  if (typeof status === 'number' && status >= 500) return 'server'
  if (err.message === 'No Notion token') return 'no_token'
  return 'unknown'
}

const HINTS = {
  offline: 'You appear to be offline. Nothing was sent to Notion.',
  network: 'Could not reach the Notion proxy — a network hiccup, not a problem with your token. Try again.',
  auth: 'Notion rejected the token. It may have been revoked or mistyped — replace it in Settings.',
  permission: 'The integration lacks permission for this. Check its capabilities in Notion.',
  not_found: 'Notion cannot see that database. Check the Database ID, and that the database is shared with your integration (Notion reports both the same way).',
  rate_limited: 'Notion is rate-limiting requests. Wait a few seconds and try again.',
  validation: 'Notion refused the data — usually a property missing or of the wrong type in your database.',
  conflict: 'Notion reported a conflicting edit. Reload, then try again.',
  server: 'Notion (or the proxy) is having trouble right now. Try again shortly.',
  no_token: 'No Notion token set. Add one in Settings.',
  unknown: ''
}

// Kinds where retrying the same request unchanged has a real chance of working.
const TRANSIENT = new Set(['offline', 'network', 'rate_limited', 'server', 'conflict'])

export function isTransientNotionError(err) {
  return TRANSIENT.has(classifyNotionError(err))
}

// One line for a toast or banner: the plain-language hint, with Notion's own
// message after it when that adds detail (validation errors name the
// offending property, which the hint can't).
export function describeNotionError(err) {
  const kind = classifyNotionError(err)
  const hint = HINTS[kind]
  const raw = (err && err.message) || ''
  if (!hint) return raw || 'Unknown error.'
  if (kind === 'validation' && raw) return `${hint} (${raw})`
  return hint
}
