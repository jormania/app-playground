// Client-side twin of api/_lib/clickdeckWatchlist.js, used by the manual
// "Refresh Release Dates" action on the Watchlist. Deliberately duplicated rather than
// imported across the api/ <-> src/ boundary (same convention as
// scripts/backfill-steam-ids.py mirroring steamMatch.js) — keep the flip
// RULES identical between the two copies if either changes. The shapes
// differ on purpose: this one returns plain game-field updates (merged into
// a game object before calling McpConnector.updateGame), since the server
// copy returns raw Notion PATCH properties instead.

import { inferTagsFromSteamData, inferMatureTag, MAX_TAGS } from './tagInference'

export function parseYearFromReleaseDateString(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null
  const match = dateStr.match(/\b(19|20)\d{2}\b/)
  return match ? parseInt(match[0], 10) : null
}

// Mature is prioritized first (a reliable required_age-based signal, not a
// keyword guess) so it never gets pushed out by the tag cap; the rest
// come from inferTagsFromSteamData's genre-passthrough + keyword matching.
export function buildInferredTags(data) {
  const tags = []
  const mature = inferMatureTag(data)
  if (mature) tags.push(mature)
  for (const t of inferTagsFromSteamData(data.genres, [data.short_description, data.about_the_game, data.detailed_description])) {
    if (!tags.includes(t)) tags.push(t)
  }
  return tags.slice(0, MAX_TAGS)
}

// See api/_lib/clickdeckWatchlist.js's resolveReleaseFlip for the full
// rationale behind these rules — kept identical here, including the cover-
// refresh-every-check / tags-derived-only-on-flip-and-only-if-empty split.
export function resolveReleaseFlip(game, appData, now = new Date()) {
  if (!game || game.releaseStatus !== 'Coming Soon') return null
  if (!appData || typeof appData !== 'object' || Array.isArray(appData)) return null
  if (!appData.success) return null

  const data = appData.data
  if (!data || Array.isArray(data)) return null

  let releaseDateStr = data.release_date?.date || ''
  if (releaseDateStr.toLowerCase() === 'to be announced') releaseDateStr = 'TBA'
  const comingSoon = data.release_date?.coming_soon
  const coverUrl = data.header_image || ''

  if (comingSoon !== false) {
    return {
      flipped: false,
      releaseDateString: releaseDateStr,
      year: parseYearFromReleaseDateString(releaseDateStr),
      checkedAt: now.toISOString(),
      coverUrl
    }
  }

  const inferredTags = (!game.tags || game.tags.length === 0) ? buildInferredTags(data) : []
  const derivedTags = inferredTags.length > 0 ? inferredTags : null
  const derivedJournal = !game.journal && data.short_description ? data.short_description : null
  const derivedDeveloper = !game.developer && Array.isArray(data.developers) && data.developers[0]
    ? data.developers[0]
    : null

  return {
    flipped: true,
    releaseDateString: releaseDateStr,
    year: parseYearFromReleaseDateString(releaseDateStr),
    releasedAt: now.toISOString(),
    checkedAt: now.toISOString(),
    coverUrl,
    derivedTags,
    derivedJournal,
    derivedDeveloper,
    // Attached server-side (api/steam-search.js's ?appids= mode) onto this
    // same appData entry whenever it resolves to actually-released — null
    // here just means the fetch itself came back empty/failed, not that the
    // game was skipped (a Coming Soon entry never reaches this branch at
    // all, see the comingSoon !== false check above).
    reviewSummary: appData.reviewSummary || null
  }
}

// Price fields from the same Steam appdetails entry the refresh already
// fetches (it requests price_overview). Mirrors resolvePriceUpdate in
// api/_lib/clickdeckPricing.js: cents become dollars, the discount becomes a
// fraction, `is_free` means a confirmed 0, and no price at all writes
// nothing — unknown is never stored as free. Returns null when the entry is
// unusable, in which case nothing was checked and nothing may be stamped.
export function resolveRefreshPrice(appData) {
  if (!appData || typeof appData !== 'object' || Array.isArray(appData) || !appData.success) return null
  const data = appData.data
  if (!data || Array.isArray(data)) return null
  if (data.price_overview) {
    const po = data.price_overview
    return { price: po.final / 100, initialPrice: po.initial / 100, discountPercent: (po.discount_percent || 0) / 100 }
  }
  if (data.is_free) return { price: 0, initialPrice: null, discountPercent: 0 }
  return {}
}

// Turns a resolved flip into the partial game-object fields to merge in
// before calling McpConnector.updateGame(id, { ...game, ...fields }). Note:
// coverUrl here only updates the local/optimistic game object — the caller
// must ALSO call McpConnector.updateGameCover separately, since Notion page
// covers PATCH through a dedicated endpoint, not the properties write
// updateGame sends (see watchlistActions.js's refreshComingSoonGames).
export function buildWatchlistUpdateFields(resolved) {
  const fields = {
    releaseDate: resolved.releaseDateString,
    priceUpdatedAt: resolved.checkedAt
  }
  if (resolved.year !== null && resolved.year !== undefined) fields.year = resolved.year
  if (resolved.coverUrl) fields.coverUrl = resolved.coverUrl
  if (resolved.flipped) {
    fields.releaseStatus = 'Released'
    fields.releasedAt = resolved.releasedAt
  }
  if (resolved.derivedTags) fields.tags = resolved.derivedTags
  if (resolved.derivedJournal) fields.journal = resolved.derivedJournal
  if (resolved.derivedDeveloper) fields.developer = resolved.derivedDeveloper
  if (resolved.reviewSummary) {
    fields.steamReviewPercent = resolved.reviewSummary.percent
    fields.steamReviewDesc = resolved.reviewSummary.desc
    fields.steamReviewCount = resolved.reviewSummary.count
    fields.reviewCheckedAt = resolved.checkedAt
  }
  return fields
}
