// The venue model, and every rule Settings enforces about it.
//
// A venue is three decisions: WHERE to look (Programme URL), WHO reads it
// (Adapter), and WHETHER to look at all right now (Status). Everything else on
// the row is presentation or carried through to a Wanderlist save.
//
// Pure — no Notion, no React, no fetch. notion.js maps this shape to and from
// Notion rows; SettingsPanel.jsx drives these functions from the UI.

import { matchAdapter, getAdapter, parseUrl } from './adapters.js'
import { fold } from './findings.js'

/** Wanderlist's closed Category vocabulary, narrowed to what a venue can be.
 *  Must stay a subset of the real one — a save has to be lossless. */
export const CATEGORIES = ['play', 'movie', 'concert', 'event', 'art', 'culture']
/** Neighbourhoods, as a closed vocabulary that MUST match the `Area` select in
 *  the Notion database exactly.
 *
 *  Same shape of trap `Adapter` fell into (§9.29): `toVenueProps` refuses to
 *  send a value that isn't here, and `normalizeVenue` blanks one it doesn't
 *  recognise — so a value added on ONE side only is silently dropped the next
 *  time that venue is edited. Unlike `Adapter`, this can't be derived from
 *  anything (there is no registry of neighbourhoods), so the guard is a test:
 *  `venues.test.js` pins the list, and adding an area means changing it here
 *  AND in Notion, in the same sitting. */
export const AREAS = [
  'centru', 'cotroceni', 'floreasca', 'dorobanti', 'tineretului', 'carol',
  'mosilor', 'victoriei', 'grozavesti',
]
export const STATUSES = ['active', 'paused']

export const DEFAULT_CATEGORY = 'event'

/** Fill in the optional half of a venue so the rest of the app never has to
 *  guard for it. `id` is the Notion page id and is absent for a draft. */
export function normalizeVenue(raw = {}) {
  const status = STATUSES.includes(raw.status) ? raw.status : 'active'
  return {
    id: raw.id ?? null,
    name: String(raw.name ?? '').trim(),
    url: String(raw.url ?? '').trim(),
    adapter: raw.adapter ?? null,
    config: raw.config ?? null,
    status,
    category: CATEGORIES.includes(raw.category) ? raw.category : DEFAULT_CATEGORY,
    area: AREAS.includes(raw.area) ? raw.area : null,
    address: raw.address ?? null,
    lastChecked: raw.lastChecked ?? null,
    lastResult: raw.lastResult ?? null,
    notes: raw.notes ?? null,
    // The shows watched here, as Notion has them (watch.js). Null where the database has no such column.
    watching: raw.watching ?? null,
    // The ones hidden here (hidden.js), likewise.
    hidden: raw.hidden ?? null,
  }
}

export function isActive(venue) {
  return normalizeVenue(venue).status === 'active'
}

/** The venues a scan should actually fetch. Pausing is the whole point of this
 *  function: a paused venue keeps its row, its notes and its place in the list,
 *  and is simply not asked for. */
export function scannable(venues) {
  return (venues ?? []).filter((v) => isActive(v) && v.url && v.adapter && v.adapter !== 'unsupported')
}

export function togglePaused(venue) {
  return { ...normalizeVenue(venue), status: isActive(venue) ? 'paused' : 'active' }
}

/** Alphabetical by name, Romanian collation (so Ț sorts as T, not after Z).
 *
 *  Paused venues stay in place rather than sinking to the bottom: the list is
 *  short and you look things up in it by name, so a stable A–Z beats a status
 *  grouping that moves a venue the moment you pause it. Paused rows are still
 *  obvious — dimmed, with a chip. */
export function sortVenues(venues) {
  return [...(venues ?? [])].sort((a, b) =>
    String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ro'))
}

/** Two URLs point at the same programme if they differ only in scheme, `www.`,
 *  a trailing slash or the query string's order. Used to refuse a duplicate. */
export function sameProgramme(a, b) {
  const ua = parseUrl(a)
  const ub = parseUrl(b)
  if (!ua || !ub) return false
  const key = (u) =>
    `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${[...u.searchParams].sort().map(([k, v]) => `${k}=${v}`).join('&')}`
  return key(ua) === key(ub)
}

/**
 * Everything Settings needs to decide whether "Add" may proceed, in one call.
 *
 * Returns `{ ok, venue, problems, warnings }`. `problems` block the add;
 * `warnings` don't — they are the honest caveats (see MARQUEE.md §8): a venue
 * with no built-in adapter can still be added against the generic JSON-LD
 * reader, but the user is told it may find nothing until an adapter is written.
 *
 * Each problem carries the `field` it belongs to, so the form can put it under
 * the input that caused it. That used to be inferred from the message text, and
 * "already watches that page" duly matched the pattern meant for the URL field.
 * Say which field you mean; don't ask a regex to guess.
 */
export function validateVenue(draft, existing = []) {
  const venue = normalizeVenue(draft)
  const problems = []
  const warnings = []
  const fail = (field, message) => problems.push({ field, message })

  if (!venue.name) fail('name', 'Give the venue a name.')

  const url = parseUrl(venue.url)
  if (!venue.url) fail('url', 'Paste the venue’s programme page URL.')
  else if (!url) fail('url', 'That doesn’t look like a URL.')
  else if (url.protocol !== 'https:') warnings.push('This page is served over plain HTTP.')

  const clash = existing.find((v) => v.id !== venue.id && sameProgramme(v.url, venue.url))
  if (clash) fail('url', `${clash.name} already watches that page.`)

  // The adapter is resolved from the URL, never typed.
  //
  // The carried-over adapter may only stand when it could actually read this URL:
  // either the URL matches it, or it is a generic reader that claims no hosts.
  // Otherwise the URL wins. Point a venue at a new site and the OLD site's reader
  // used to survive the edit — the form said "no built-in reader for this site"
  // while the row quietly kept the previous one, so the next check went on failing
  // against a site that was no longer there. (Filarmonica, moved to Oveit,
  // 2026-08-26.) The rule now is simply: what is saved is what the form said.
  //
  // One deliberate exception: the URL genuinely NOT CHANGING at all. Some
  // adapters (Quantic — see registry.js's own header) are pinned to a specific
  // id BECAUSE the URL's own host is ambiguous between two real readers, and
  // re-running host-matching on every save would silently flip such a venue
  // back to the generic auto-detected one the moment its Notes were edited,
  // even though nothing about what to read changed. Detected by comparing
  // against this same venue's OWN previously-saved URL, not by trusting the
  // draft's adapter blindly — a genuine URL edit still re-resolves as above.
  const previous = venue.id ? existing.find((v) => v.id === venue.id) : null
  const urlUnchanged = Boolean(previous) && previous.url === venue.url
  const matched = url ? matchAdapter(venue.url) : null
  const carried = venue.adapter && venue.adapter !== 'unsupported' ? getAdapter(venue.adapter) : null
  const carriedFits = carried && (carried.id === matched?.adapter || carried.hosts.length === 0)
  const resolved = urlUnchanged && carried
    ? { adapter: carried.id, config: venue.config, rung: carried.rung, label: carried.label }
    : matched ?? (carriedFits
      ? { adapter: carried.id, config: venue.config, rung: carried.rung, label: carried.label }
      : null)

  if (resolved) {
    venue.adapter = resolved.adapter
    venue.config = resolved.config ?? null
  } else if (url) {
    venue.adapter = 'jsonld'
    venue.config = null
    warnings.push(
      'No built-in reader for this site. Marquee will try the generic schema.org reader; if the page doesn’t publish structured events, this venue needs a small adapter written before it can be scanned.',
    )
  }

  return {
    ok: problems.length === 0,
    venue,
    problems,
    warnings,
    matched: Boolean(matched),
    /** The first problem on one field, for that field's error slot. */
    problemFor: (field) => problems.find((p) => p.field === field)?.message,
  }
}

/** A best-effort venue name from the URL, so the name field starts filled in.
 *  `eventbook.ro/hall/cinema-union` → `Cinema Union`. */
export function suggestName(rawUrl) {
  const url = parseUrl(rawUrl)
  if (!url) return ''
  const matched = matchAdapter(rawUrl)
  const slug = matched?.config ?? url.pathname.split('/').filter(Boolean).pop() ?? ''
  if (slug && /[a-z]/i.test(slug)) {
    return slug
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim()
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '').split('.')[0]
  return host.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

/** Free-text search across a venue's own fields, folded through the same
 *  diacritic-insensitive `fold` the programme's search and the dedupe matcher
 *  already use — so "taranului" finds "Cinema Muzeul Țăranului", and the
 *  address and area filled in on every row are searchable too ("academiei",
 *  "grozavesti"). A blank query returns everything unfiltered rather than
 *  nothing, exactly as `searchProductions` does. */
export function searchVenues(venues, query) {
  const q = fold(query)
  if (!q) return venues ?? []
  return (venues ?? []).filter((v) => (
    fold(v.name).includes(q)
    || fold(v.area ?? '').includes(q)
    || fold(v.address ?? '').includes(q)
    || fold(v.url ?? '').includes(q)
  ))
}
