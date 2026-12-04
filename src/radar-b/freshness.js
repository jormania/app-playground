// What the reader is looking at, as far as the APP's own copy goes: fresh from
// Notion, the device's cached copy, an offline device, or a refresh that failed.
// Pure; App.jsx feeds it the facts.
//
// This is a different clock from an event's own `Checked` date. `Checked` says
// when /recommend in Bucharest last verified an event against its source (the
// masthead's "updated … by /recommend" and a card's stale note). `fetchedAt`
// here says when this device last read the rows from Notion. A copy fetched a
// minute ago can hold an event nobody has verified for a month, and a cache from
// last week can hold rows checked the day before it was read; neither clock
// stands in for the other.

import { relativeDays, startOfDay, daysBetween } from './dates.js'

/** When the stream's copy was read: the older of the Radar and Wanderlist reads,
 *  since the stream is made of both. If either has never been read, the copy has
 *  no honest age (null): a fresh Wanderlist read must not make a stream with no
 *  Radar rows look current. Falls back to a cache written before per-source
 *  times were kept (`cachedAt` alone). */
export function copyFetchedAt(cache) {
  if (!cache) return null
  const f = cache.fetchedAt
  if (f) return typeof f.events === 'number' && typeof f.saved === 'number' ? Math.min(f.events, f.saved) : null
  return typeof cache.cachedAt === 'number' ? cache.cachedAt : null
}

/** The per-source read times after a refresh: a source that answered gets `at`;
 *  one that failed keeps the time it was last actually read. A failed refresh
 *  never makes the copy look newer than it is. */
export function nextFetchedAt(prev, settled, at) {
  const legacy = typeof prev?.cachedAt === 'number' ? prev.cachedAt : null
  const out = {}
  for (const key of ['events', 'saved', 'suggested']) {
    out[key] = settled[key] ? at : (prev?.fetchedAt?.[key] ?? legacy)
  }
  return out
}

/**
 * The state worth telling the reader.
 *   demo    — no token: the fixtures, nothing to be fresh about
 *   offline — the device says it has no network; showing the copy from `since`
 *   failed  — the last refresh read nothing; showing the copy from `since`
 *   partial — the last refresh read some sources, not all
 *   cached  — no refresh has finished yet this session; showing the device's copy
 *   live    — the last refresh read everything (the normal state: said nowhere)
 */
export function connectionState({ live, online = true, lastResult = null, cache = null }) {
  const since = copyFetchedAt(cache)
  if (!live) return { state: 'demo', since: null }
  if (!online) return { state: 'offline', since }
  if (lastResult === 'failed') return { state: 'failed', since }
  if (lastResult === 'partial') return { state: 'partial', since }
  if (lastResult === 'ok') return { state: 'live', since }
  return { state: since ? 'cached' : 'loading', since }
}

/** "5 min ago", "3 h ago", then the day words the rest of the app uses. */
export function relativeAge(since, now, t) {
  if (typeof since !== 'number') return null
  const ms = Math.max(0, now.getTime() - since)
  const min = Math.floor(ms / 60_000)
  if (min < 1) return t('fresh.justNow')
  if (min < 60) return t('fresh.minutesAgo', { n: min })
  const days = daysBetween(startOfDay(new Date(since)), startOfDay(now))
  if (days === 0) return t('fresh.hoursAgo', { n: Math.floor(min / 60) })
  return relativeDays(days, t)
}
