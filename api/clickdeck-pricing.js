import { resolvePriceUpdate, buildPatchProperties } from './_lib/clickdeckPricing.js'
import { resolveReleaseFlip, buildWatchlistPatchProperties } from './_lib/clickdeckWatchlist.js'
import { dramatizeRichText } from './_lib/clickdeckDramatize.js'
import { fetchReviewSummary, buildReviewPatchProperties, isReviewCheckStale } from './_lib/clickdeckReviews.js'
import { originAllowed, rateLimited, clientIp } from './_shared.js'
import { kvGet, kvSet, kvConfigured } from './_lib/kv.js'

// One Steam request per App ID (the multi-appid form is dead — see the loop
// below) means a few-hundred-game collection needs well over the default
// serverless budget. Vercel caps this at the plan's ceiling (300s on Pro).
export const maxDuration = 300

// The most recent run's summary — the same object this handler returns at
// the end of a real sync — persisted so Settings' "Last Sync" panel can
// show it without needing to trigger a fresh run just to check. Read via
// ?status=1 (browser-facing, so gated by originAllowed/rateLimited like any
// other endpoint this app exposes to the client — the main sync path below
// is unchanged and still meant for Vercel Cron's server-to-server call).
const LAST_RUN_KEY = 'clickdeck:pricing:last-run'
// Every real (non-dry) run's start and end, kept apart from LAST_RUN_KEY so a
// failed or killed run never replaces the last good summary. A run Vercel
// kills at maxDuration never reaches its own finally, so it stays
// `running` here; Settings reads a long-`running` attempt as "didn't finish".
const LAST_ATTEMPT_KEY = 'clickdeck:pricing:last-attempt'

// KV is best-effort throughout: a failed status write must never fail a run.
async function kvSetSafe(key, value) {
  try { await kvSet(key, value) } catch { /* best-effort */ }
}

// The last 4 hex digits of the database the cron runs against, so Settings
// can say whether that is the database connected in the browser without the
// server disclosing the id itself.
export function dbFingerprint(id) {
  const hex = String(id || '').replace(/-/g, '').toLowerCase()
  return /^[0-9a-f]{32}$/.test(hex) ? hex.slice(-4) : null
}

// Vercel stops the whole job at 300 s. Journals left over are done the next night.
const JOURNAL_DEADLINE_MS = 270_000

/**
 * Colours the mood words of every journal entry that is short of its share (see
 * _lib/clickdeckDramatize.js for what that means). Settled entries cost one read and no write.
 */
async function styleJournals({ token, dbId, isTest, deadline }) {
  const headers = { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }
  const out = { journalsRead: 0, journalsDramatized: 0, highlightsAdded: 0, journalsFailed: 0, styledGames: [] }
  try {
    let rows = []
    let cursor
    do {
      const res = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          page_size: 100,
          filter: { property: 'Journal/Notes', rich_text: { is_not_empty: true } },
          ...(cursor ? { start_cursor: cursor } : {})
        })
      })
      if (!res.ok) throw new Error(`Journal query failed (${res.status}): ${await res.text()}`)
      const data = await res.json()
      rows = rows.concat(data.results || [])
      cursor = data.has_more ? data.next_cursor : undefined
    } while (cursor)
    out.journalsRead = rows.length

    for (const page of rows) {
      if (Date.now() > deadline) break
      const { segments, highlighted, changed } = dramatizeRichText(page.properties['Journal/Notes']?.rich_text || [])
      // Notion takes at most 100 pieces of rich text in one property.
      if (!changed || segments.length > 100) continue
      if (!isTest) {
        const res = await fetch(`https://api.notion.com/v1/pages/${page.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ properties: { 'Journal/Notes': { rich_text: segments } } })
        })
        await new Promise(r => setTimeout(r, 300))
        if (!res.ok) {
          out.journalsFailed++
          console.error(`Failed to style the journal of page ${page.id}`, await res.text())
          continue
        }
      }
      out.journalsDramatized++
      out.highlightsAdded += highlighted
      if (out.styledGames.length < 20) out.styledGames.push(page.properties['Title']?.title?.[0]?.plain_text || 'Unknown')
    }
  } catch (err) {
    out.journalsFailed = out.journalsFailed || 1
    console.error('Journal pass failed:', err.message)
  }
  return out
}

export default async function handler(req, res) {
  if (req.query && req.query.status) {
    if (!originAllowed(req.headers.origin)) {
      res.status(403).json({ message: 'Origin not allowed.' })
      return
    }
    if (rateLimited(clientIp(req))) {
      res.status(429).json({ message: 'Too many requests — try again shortly.' })
      return
    }
    const [lastRun, lastAttempt] = await Promise.all([kvGet(LAST_RUN_KEY), kvGet(LAST_ATTEMPT_KEY)])
    res.status(200).json({
      kvConfigured: kvConfigured(),
      lastRun,
      lastAttempt: lastAttempt || null,
      dbFingerprint: dbFingerprint(process.env.CLICKDECK_DB_ID)
    })
    return
  }

  const token = process.env.CLICKDECK_NOTION_TOKEN
  const dbId = process.env.CLICKDECK_DB_ID
  const secret = process.env.CRON_SECRET
  // ?test=1 is a DRY RUN: it needs no secret, so it must not be able to
  // change anything. It reads Notion and Steam exactly as a real run does and
  // reports what it WOULD write, but sends no PATCH and records nothing in
  // KV. (It used to skip auth and then run the full live sync.)
  const isTest = Boolean(req.query && (req.query.test || req.query.testSend))

  if (!token || !dbId) {
    res.status(501).json({ message: 'Click Deck pricing cron not fully configured (need CLICKDECK_NOTION_TOKEN, CLICKDECK_DB_ID).' })
    return
  }

  // Auth gate
  if (!isTest && secret) {
    const auth = req.headers.authorization || ''
    const q = (req.query && (req.query.secret || req.query.key)) || ''
    if (auth !== `Bearer ${secret}` && q !== secret) {
      res.status(401).json({ message: 'Unauthorised.' })
      return
    }
  }

  const startedAt = new Date().toISOString()

  // ?journals=1: only the journal pass, for styling existing entries without a whole sync.
  // Same auth and same dry run as above; it touches no price and claims no nightly run.
  if (req.query?.journals) {
    const journals = await styleJournals({ token, dbId, isTest, deadline: Date.parse(startedAt) + JOURNAL_DEADLINE_MS })
    if (!isTest) {
      const last = await kvGet(LAST_RUN_KEY).catch(() => null)
      if (last) await kvSetSafe(LAST_RUN_KEY, { ...last, ...journals })
    }
    res.status(200).json({ ...journals, ...(isTest ? { dryRun: true } : {}) })
    return
  }

  if (!isTest) await kvSetSafe(LAST_ATTEMPT_KEY, { status: 'running', startedAt })

  try {
    // 1. Fetch all games from Notion that have a Steam App ID.
    // We fetch ALL games because the user wants prices for everything (Backlog, Playing, Completed, Abandoned).
    // Paginated — a single page_size:100 request silently capped this at the
    // first 100 rows forever once the collection grew past that (confirmed
    // live: 121 games have a Steam App ID as of 2026-07-23, so 21 of them
    // were never being checked at all — no price, no release-flip, nothing).
    let rows = []
    let notionCursor
    do {
      const notionRes = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          page_size: 100,
          filter: {
            property: 'Steam App ID',
            number: { is_not_empty: true }
          },
          ...(notionCursor ? { start_cursor: notionCursor } : {})
        })
      })

      if (!notionRes.ok) {
        throw new Error(`Notion query failed (${notionRes.status}): ${await notionRes.text()}`)
      }

      const data = await notionRes.json()
      rows = rows.concat(data.results || [])
      notionCursor = data.has_more ? data.next_cursor : undefined
    } while (notionCursor)

    const gamesToUpdate = rows.map(page => ({
      pageId: page.id,
      // Only read for the "Last Sync" summary's human-readable flip list
      // below — never written back.
      title: page.properties['Title']?.title?.[0]?.plain_text || 'Unknown',
      appId: parseInt(page.properties['Steam App ID']?.number || 0, 10),
      currentPrice: page.properties['Current Price']?.number,
      initialPrice: page.properties['Initial Price']?.number,
      discountPercent: page.properties['Discount Percent']?.number,
      // Only present once a user has clicked "Patch Database for Watchlist
      // Schema" — undefined key means resolveReleaseFlip's releaseStatus
      // check below always safely no-ops for anyone who hasn't patched yet.
      releaseStatus: page.properties['Release Status']?.select?.name,
      // Only read so resolveReleaseFlip can tell "already has one" from
      // "still blank" when deciding whether to derive tags/journal/developer
      // from Steam on a flip — never written back except via that derivation.
      tags: page.properties['Tags']?.multi_select?.map(t => t.name) || [],
      journal: page.properties['Journal/Notes']?.rich_text?.map(rt => rt.plain_text).join('') || '',
      developer: page.properties['Developer/Studio']?.select?.name || '',
      // Only read to decide whether reviews should be (re)checked this run —
      // see the shouldCheckReviews gate below. Never written except via
      // buildReviewPatchProperties.
      reviewCheckedAt: page.properties['Review Checked At']?.date?.start || null
    })).filter(g => g.appId > 0)

    if (gamesToUpdate.length === 0) {
      if (!isTest) await kvSetSafe(LAST_ATTEMPT_KEY, { status: 'ok', startedAt, finishedAt: new Date().toISOString() })
      res.status(200).json({ message: 'No games with Steam App IDs found to update.', ...(isTest ? { dryRun: true } : {}) })
      return
    }

    // 2. Query Steam appdetails, ONE App ID per request.
    // Steam's appdetails endpoint no longer accepts a comma-separated list of
    // appids — the multi-appid form now returns HTTP 400 (verified July 2026,
    // both with and without a filters param). It used to be batched 15 at a
    // time here; that silently broke both the nightly pricing sync AND the
    // Coming Soon -> Released auto-flip, since every chunk 400'd. A modest
    // per-request delay keeps us well under Steam's ~200-req/5-min IP limit
    // for a collection of a few hundred games; individual failures are
    // tolerated (skipped) rather than aborting the whole run.
    const results = []

    for (const game of gamesToUpdate) {
      // Widened from price_overview-only so the same call also tells us
      // whether a Coming Soon game has launched — previously "no price" and
      // "unreleased" were indistinguishable, which is exactly the ambiguity
      // the Watchlist feature's release_date.coming_soon check replaces.
      // `basic` is what makes header_image/short_description available
      // (cover + journal derivation), `genres`/`developers` are what make
      // flip-time tag/developer derivation possible — all only ever acted
      // on for Coming Soon rows (see resolveReleaseFlip), so this doesn't
      // add per-request cost for the rest of the collection.
      const steamRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${game.appId}&cc=US&filters=basic,price_overview,release_date,genres,developers`)

      if (!steamRes.ok) {
        console.error(`Steam API failed for app ${game.appId}`)
        await new Promise(r => setTimeout(r, 250))
        continue
      }

      const steamData = await steamRes.json()
      // Steam sometimes returns an empty array [] for invalid/delisted
      // appids instead of an object — the resolvers handle that.
      const appData = steamData[game.appId.toString()]
      const update = resolvePriceUpdate(game, appData)
      const releaseFlip = resolveReleaseFlip(game, appData)

      // Reviews are only ever checked for games that are actually Released
      // right now — including one that just flipped Coming Soon -> Released
      // in THIS very check (releaseFlip.flipped), not just games that were
      // already Released before this run started. Missing that second case
      // would mean a freshly-launched title has to wait a further 7 days
      // (isReviewCheckStale below) for its first review data purely because
      // this check happened to also be the moment it launched — exactly the
      // "populate when a game flips to Released" case this feature is
      // supposed to cover. Still excludes Coming Soon (guaranteed-empty
      // review summary — verified live) and Ignored (hard-excluded from
      // every view that would ever show this data), and gated on a 7-day
      // staleness window for everything already-Released — unlike price, a
      // review consensus barely moves day to day, so hitting every
      // Released game every night would roughly double this loop's Steam
      // calls for no real freshness benefit.
      const effectiveReleaseStatus = game.releaseStatus || 'Released'
      const isNowReleased = effectiveReleaseStatus === 'Released' || releaseFlip?.flipped === true
      let reviewSummary = null
      if (isNowReleased && isReviewCheckStale(game.reviewCheckedAt)) {
        reviewSummary = await fetchReviewSummary(game.appId)
        await new Promise(r => setTimeout(r, 250))
      }

      if (update || releaseFlip || reviewSummary) {
        results.push({ pageId: game.pageId, title: game.title, update, releaseFlip, reviewSummary, flipped: Boolean(releaseFlip?.flipped) })
      }

      // polite delay between per-app requests
      await new Promise(r => setTimeout(r, 250))
    }

    // 3. Patch Notion for every game we successfully checked against Steam.
    // Price Updated At always gets stamped so StatsView's sync indicator is a
    // trustworthy "last checked" timestamp — the price/discount fields only
    // get rewritten when they actually differ, to avoid nightly no-op noise
    // on stable-priced games.
    let patched = 0
    const flippedThisRun = []
    for (const result of results) {
      // Merge the pricing patch and the watchlist patch into one PATCH per
      // page — same rate-limit budget as before this feature, just a wider
      // properties object when a game happens to need both.
      const properties = {
        ...(result.update ? buildPatchProperties(result.update) : {}),
        ...(result.releaseFlip ? buildWatchlistPatchProperties(result.releaseFlip) : {}),
        ...(result.reviewSummary ? buildReviewPatchProperties(result.reviewSummary) : {})
      }
      // Cover art is a Notion page-level field, not a property — PATCHed as
      // a sibling of `properties` in the same request. Only present on rows
      // resolveReleaseFlip actually touched (Coming Soon rows), and only
      // when Steam gave us a header image.
      const body = { properties }
      if (result.releaseFlip?.coverUrl) {
        body.cover = { type: 'external', external: { url: result.releaseFlip.coverUrl } }
      }
      if (isTest) {
        patched++
        if (result.flipped) flippedThisRun.push({ pageId: result.pageId, title: result.title, releaseDate: result.releaseFlip.releaseDateString })
        continue
      }
      const patchRes = await fetch(`https://api.notion.com/v1/pages/${result.pageId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      })

      if (patchRes.ok) {
        patched++
        // Every flip is logged so the first production run (and every run
        // after) is auditable without needing to query Notion separately.
        if (result.flipped) {
          console.log(`[watchlist] Coming Soon -> Released: page ${result.pageId} (${result.releaseFlip.releaseDateString || 'no date given'})`)
          flippedThisRun.push({ pageId: result.pageId, title: result.title, releaseDate: result.releaseFlip.releaseDateString })
        }
      } else {
        console.error(`Failed to patch Notion for page ${result.pageId}`, await patchRes.text())
      }
      // polite delay
      await new Promise(r => setTimeout(r, 300))
    }

    // 4. Journals: a separate pass, over every row with a journal, App ID or not. It never
    // fails the run: what was found out above is already written.
    const journals = await styleJournals({ token, dbId, isTest, deadline: Date.parse(startedAt) + JOURNAL_DEADLINE_MS })
    const checkedIds = new Set(results.map(r => r.pageId))

    const summary = {
      ranAt: new Date().toISOString(),
      processed: gamesToUpdate.length,
      checked: results.length,
      priceChanges: results.filter(r => r.update?.priceChanged).length,
      releaseFlips: flippedThisRun.length,
      flippedGames: flippedThisRun,
      reviewsChecked: results.filter(r => r.reviewSummary).length,
      successfullyPatched: patched,
      // By name, so Settings can say which ones and not only how many.
      uncheckedGames: gamesToUpdate.filter(g => !checkedIds.has(g.pageId)).map(g => g.title).slice(0, 20),
      priceChangedGames: results.filter(r => r.update?.priceChanged).map(r => r.title).slice(0, 20),
      ...journals
    }
    if (isTest) {
      // Same shape as a real summary, but the write counts are what WOULD
      // have been written. Nothing is persisted.
      res.status(200).json({ ...summary, dryRun: true })
      return
    }
    // Best-effort — a KV write failure shouldn't fail a run that otherwise
    // succeeded; Settings' "Last Sync" panel just shows the previous value
    // (or "never") until the next successful run.
    await kvSetSafe(LAST_RUN_KEY, summary)
    await kvSetSafe(LAST_ATTEMPT_KEY, { status: 'ok', startedAt, finishedAt: new Date().toISOString() })
    res.status(200).json(summary)

  } catch (err) {
    if (!isTest) {
      await kvSetSafe(LAST_ATTEMPT_KEY, {
        status: 'failed',
        startedAt,
        finishedAt: new Date().toISOString(),
        // Short: ?status=1 is readable by any caller, and Notion's error body
        // is not needed to tell that the run failed.
        error: String(err.message || 'Unknown error').slice(0, 160)
      })
    }
    res.status(502).json({ message: err.message })
  }
}
