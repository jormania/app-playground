// What a failed Notion call means for the person using Loom, and whether it is
// worth waiting for. "Not now" failures (offline, rate-limited, Notion having a
// bad minute) keep the change and retry it later; anything else was refused and
// is put back. Shared by useLoom and the error screen.

// The relay or the network was the problem, not the request.
// Only a real network failure counts when there is no status: a bug in Loom's
// own code (a TypeError from parsing, say) is not "offline", and treating it so
// would park that change at the head of the outbox for ever (LOOM_AUDIT.md,
// final review). notionClient tags transport failures `network: true`.
export function isNotNow(err) {
  const status = err?.status
  if (typeof status === 'number') return status === 429 || status >= 500
  if (err?.network) return true
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') return true
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message || '')) return true
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

// One plain sentence a person can act on.
export function describeError(err) {
  const status = err?.status
  if (typeof status !== 'number') {
    return isNotNow(err)
      ? 'No connection — your changes are kept and will sync when you’re back online.'
      : `Something went wrong: ${err?.message || 'unknown error'}`
  }
  if (status === 401) return 'Notion didn’t accept the token. Check it in Settings.'
  if (status === 403) return 'Your integration can’t open that database. Share it with the integration in Notion (••• → Connections).'
  if (status === 404) return 'Notion can’t find that database. Check the link in Settings, and that the database is shared with your integration.'
  if (status === 429) return 'Notion asked Loom to slow down. Your change is kept and will be retried.'
  if (status >= 500) return 'Notion is having trouble right now. Your change is kept and will be retried.'
  return err?.message || 'Notion refused that change.'
}
