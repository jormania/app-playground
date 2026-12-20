// Shared "fetch this App ID's Steam review summary" helper — one lightweight
// GET, no reverse-engineered handshake (unlike HLTB's real scrape). Used by
// all four server-side fetch sites: the nightly pricing cron, steam-search.js's
// ?appId= mode, clickdeck-studio-search.js, and the flip-time enrichment in
// clickdeckWatchlist.js.
//
// Source: Steam's public IStoreBrowseService/GetItems API with
// data_request.include_reviews — no key needed. `summary_filtered` is the
// all-languages summary the store page shows (the old language=all number);
// `summary_language_specific` would be English only.
//
// History: until 2026-12 this read store.steampowered.com/appreviews/<appid>?json=1.
// Around 2026-10-20 Steam started 302-redirecting that endpoint to the store
// front page for every client, so every check silently returned null and no
// Review Checked At was stamped for two months (prices kept syncing, which hid
// it). Found and switched 2026-12-20; verified live against both a released
// title and an unreleased one.
//
// Every call site is expected to skip Coming Soon games entirely rather than
// call this for them — verified live that an unreleased game comes back as
// `{review_count: 0, review_score_label: "No user reviews"}`, structurally
// identical to a released-but-genuinely-unreviewed indie. Calling it for
// Coming Soon rows would be both a wasted request and a source of ambiguity
// this module can't resolve on its own; the "never checked" vs "checked,
// nothing there" distinction only works if callers hold up their end.
const STORE_BROWSE_URL = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/'

export function reviewSummaryUrl(appId) {
  const input = {
    ids: [{ appid: Number(appId) }],
    context: { language: 'english', country_code: 'US' },
    data_request: { include_reviews: true }
  }
  return `${STORE_BROWSE_URL}?input_json=${encodeURIComponent(JSON.stringify(input))}`
}

// Reads the App ID back out of a reviewSummaryUrl() — for tests and logs.
export function appIdOfReviewUrl(url) {
  try {
    const input = JSON.parse(new URL(url).searchParams.get('input_json'))
    return input?.ids?.[0]?.appid ?? null
  } catch (_err) {
    return null
  }
}

export async function fetchReviewSummary(appId) {
  if (!appId) return null
  try {
    const res = await fetch(reviewSummaryUrl(appId))
    if (!res.ok) return null
    const data = await res.json()
    const item = data?.response?.store_items?.[0]
    // success: 1 is a found app; anything else (e.g. 15 for an unknown ID) is a failed lookup.
    if (!item || item.success !== 1) return null

    const summary = item.reviews?.summary_filtered
    if (!summary || !summary.review_count) {
      // A real, successful check that just found nothing — still a valid
      // result (not a failure), so callers still stamp Review Checked At.
      return { percent: 0, count: 0, desc: summary?.review_score_label || 'No user reviews' }
    }
    return { percent: summary.percent_positive, count: summary.review_count, desc: summary.review_score_label || '' }
  } catch (_err) {
    return null
  }
}

// Builds the Notion PATCH properties for a resolved review summary. Callers
// only invoke this with a non-null summary (same paired-function convention
// as clickdeckPricing.js's resolvePriceUpdate/buildPatchProperties) — a
// failed fetch (network error, bad response) writes nothing at all, so
// Review Checked At only ever reflects a genuinely successful check.
export function buildReviewPatchProperties(summary, now = new Date()) {
  return {
    'Review Checked At': { date: { start: now.toISOString() } },
    'Steam Review %': { number: summary.percent },
    'Steam Review Desc': { rich_text: summary.desc ? [{ text: { content: summary.desc } }] : [] },
    'Steam Review Count': { number: summary.count }
  }
}

// How often the nightly cron re-checks a Released game's reviews — review
// consensus moves far slower than price, so there's no need to hit every
// game every night the way pricing does (a real Steam-rate-limit/runtime
// concern once this loop already makes one appdetails call per game).
export const REVIEW_RECHECK_DAYS = 7

export function isReviewCheckStale(reviewCheckedAt, now = new Date()) {
  if (!reviewCheckedAt) return true
  const daysSince = (now.getTime() - new Date(reviewCheckedAt).getTime()) / (1000 * 60 * 60 * 24)
  return daysSince >= REVIEW_RECHECK_DAYS
}
