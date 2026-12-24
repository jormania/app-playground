import { originAllowed, rateLimited, clientIp } from './_shared.js'
import { fetchReviewSummary } from './_lib/clickdeckReviews.js'
import { searchLengths, LengthNotConfigured } from './_lib/clickdeckLength.js'

// Four modes on one endpoint, kept together deliberately — Vercel's Hobby
// plan caps a deployment at 12 serverless functions, and this repo sits
// right at that limit, so a near-identical Steam-appdetails proxy
// (api/clickdeck-appdetails.js) was merged in here, and later Click Deck's
// game-length lookup (once api/clickdeck-hltb.js) too, to give The Long Listen a
// slot. Distinguished by which query param is present:
//   ?mode=length&term=&appId=  how long a game takes, from IGDB (Editor's
//               FETCH LENGTH) — see api/_lib/clickdeckLength.js. `mode=hltb`
//               is its old name: vercel.json rewrites /api/clickdeck-hltb
//               onto it, and a cached bundle still calls it.
//   ?term=      Steam storesearch by title (Editor's FETCH STEAM)
//   ?appId=     single App ID -> cover URL + review summary (Editor's
//               FETCH STEAM cover leg, and the standalone FETCH RATING
//               button/populate-on-add — see GameEditorModal.jsx)
//   ?appids=    comma-separated App IDs -> raw appdetails map, one Steam
//               request per id with a polite delay (Watchlist's manual
//               "Refresh Release Dates" and the un-ignore recheck)
export const maxDuration = 60

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ message: 'Use GET to /api/steam-search.' })
    return
  }

  if (!originAllowed(req.headers.origin)) {
    res.status(403).json({ message: 'Origin not allowed.' })
    return
  }

  if (rateLimited(clientIp(req))) {
    res.status(429).json({ message: 'Too many requests — try again shortly.' })
    return
  }

  const { term, appId, appids, mode } = req.query || {}

  if (mode === 'length' || mode === 'hltb') {
    if (!term || typeof term !== 'string') {
      res.status(400).json({ message: 'Missing search term.' })
      return
    }
    try {
      res.status(200).json({ items: await searchLengths({ term, appId }) })
    } catch (err) {
      if (err instanceof LengthNotConfigured) res.status(503).json({ message: err.message })
      else res.status(502).json({ message: `Could not look up the length: ${err.message}.` })
    }
    return
  }

  try {
    if (appids && typeof appids === 'string') {
      const ids = appids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => Number.isInteger(n) && n > 0)
      if (ids.length === 0) {
        res.status(400).json({ message: 'No valid appids provided.' })
        return
      }
      const combined = {}
      for (const id of ids) {
        // basic -> header_image/short_description (cover + journal refresh),
        // genres/developers -> flip-time tag/developer derivation. See
        // api/_lib/clickdeckWatchlist.js's resolveReleaseFlip.
        const steamRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&cc=US&filters=basic,price_overview,release_date,genres,developers`)
        if (!steamRes.ok) continue
        const data = await steamRes.json()
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          Object.assign(combined, data)
          // Only fetched for an entry that's actually released (a flip
          // observed just now, or already Released — the un-ignore recheck
          // hits this same branch for either outcome) — see
          // api/_lib/clickdeckReviews.js's header comment for why a Coming
          // Soon game's review summary is guaranteed empty. Attached onto
          // the entry itself so watchlistResolver.js's resolveReleaseFlip
          // (manual "Refresh Release Dates") and unignoreGame can both read
          // it straight off the same response they already have in hand.
          const entry = data[String(id)]
          const isComingSoon = entry?.data?.release_date?.coming_soon === true
          if (entry?.success && entry?.data && !isComingSoon) {
            entry.reviewSummary = await fetchReviewSummary(id)
            await new Promise(r => setTimeout(r, 200))
          }
        }
        // Polite delay between individual requests
        await new Promise(r => setTimeout(r, 200))
      }
      res.status(200).json(combined)
      return
    }

    if (appId && typeof appId === 'string') {
      // Widened from filters=basic-only so this same call can also decide
      // whether the game is still Coming Soon, without a second appdetails
      // round-trip.
      const detailsRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&cc=US&filters=basic,release_date`)
      const detailsData = await detailsRes.json()
      const detail = detailsData[appId]

      let coverUrl = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`
      if (detail && detail.success && detail.data && detail.data.header_image) {
        coverUrl = detail.data.header_image
      }

      // Reviews are never fetched for a game still Coming Soon — see
      // api/_lib/clickdeckReviews.js's header comment for why that call is
      // guaranteed to return nothing useful for one. Only skipped when
      // Steam explicitly confirms coming_soon: true; an unclear/absent
      // answer still attempts the fetch (a real "0 reviews" result is a
      // valid, harmless outcome — the guaranteed-empty case is the one
      // worth actually avoiding).
      const isComingSoon = detail?.data?.release_date?.coming_soon === true
      const reviewSummary = isComingSoon ? null : await fetchReviewSummary(appId)

      res.status(200).json({ coverUrl, reviewSummary })
      return
    }

    if (!term || typeof term !== 'string') {
      res.status(400).json({ message: 'Missing search term, appId or appids.' })
      return
    }

    const targetUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`
    const steamRes = await fetch(targetUrl)
    const text = await steamRes.text()

    res.status(steamRes.status)
    res.setHeader('Content-Type', 'application/json')
    res.send(text || '{}')
  } catch (err) {
    res.status(502).json({ message: `Proxy could not reach Steam API: ${err.message}` })
  }
}
