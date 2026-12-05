/**
 * Open Graph previews for a Link thing's `link`, cached on the device —
 * same "one cached blob per key, pruned when unused" shape as
 * `vectorCache.ts`, keyed by URL rather than thing id since the preview is a
 * property of the page, not of any one thing that happens to point at it.
 *
 * Fetched through `/api/notion-photo-proxy?mode=link-preview` (see that
 * file's header for why link previews live in a Notion-named proxy — the
 * repo's serverless-function budget was already full). A page's title,
 * description and social image change rarely enough that a month-long TTL
 * trades a little staleness for not re-fetching the same link every time its
 * plate renders.
 *
 * ── Why this is paced, like every other network path in the app ──────────
 * The Forest renders every kept thing at once, so a forest holding thirty
 * Link things mounts thirty of these at the same instant. Unpaced, that is
 * thirty parallel requests into a relay that allows twenty per ten seconds
 * (`api/_shared.js`) — most come back 429, a failed preview isn't cached, and
 * so it re-fails identically on every subsequent load. Not a transient
 * glitch: a permanently preview-less forest.
 *
 * That is precisely the bug `lib/requestQueue.ts` was written for, so this
 * reuses it rather than inventing a second pacing scheme. A smaller burst
 * than Notion's, since previews are cosmetic and must never be what delays a
 * real write.
 */
import { get, set, del, keys } from 'idb-keyval'
import { createRequestQueue } from './requestQueue'
import { mayFetchPreview } from './linkPrivacy'

const PREFIX = 'silva:linkpreview:'
const TTL_MS = 30 * 24 * 60 * 60 * 1000

const previewQueue = createRequestQueue({ burstCapacity: 6, refillIntervalMs: 700 })

/** URLs currently being fetched, so the same link on several things — or the
 *  same plate re-mounting mid-flight — costs exactly one request. */
const inFlight = new Map<string, Promise<LinkPreview | null>>()

export interface LinkPreview {
  title: string | null
  description: string | null
  image: string | null
  siteName: string
  /** The byline, when the page prints one and it reads as a name rather
   *  than a profile URL (see `api/_lib/linkPreview.js`). Optional because a
   *  preview cached before these two fields existed has neither — a month
   *  of TTL outlives a deploy. */
  author?: string | null
  /** Publication year only — a full ISO timestamp is precision no specimen
   *  label wants. Optional for the same reason as `author`. */
  publishedYear?: string | null
  /** The site's own icon (api/_lib/linkPreview.js `pageFavicon`). Optional:
   *  previews cached before it existed have none, and the card falls back to
   *  a lettered mark. */
  favicon?: string | null
  /** Where the URL actually led, after redirects — a `share.google` link's
   *  real site. Optional for the same reason. */
  finalUrl?: string | null
  url: string
}

type PreviewListener = (url: string, preview: LinkPreview) => void
const listeners = new Set<PreviewListener>()

/** Called whenever a preview is fetched fresh, so a view holding a map of
 *  many previews (the library's site facet) can fold the new one in without
 *  every card reporting back up. Returns the unsubscribe. */
export function onLinkPreview(listener: PreviewListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Whatever is already cached for these URLs — never a network request, and
 * past-TTL entries included (a month-old preview is still the right site
 * name for a facet). For whole-collection views: the site filter, search
 * over page descriptions, "missing preview". The cards themselves still go
 * through `getLinkPreview`, which fetches what is missing.
 */
export async function peekLinkPreviews(urls: Iterable<string>): Promise<Map<string, LinkPreview>> {
  const out = new Map<string, LinkPreview>()
  await Promise.all([...new Set(urls)].map(async (url) => {
    try {
      const cached = await get<CachedPreview>(cacheKey(url))
      if (cached?.preview) out.set(url, cached.preview)
    } catch {
      // Nothing cached is the same as nothing known.
    }
  }))
  return out
}

/**
 * Which shape of preview the server returned when this entry was stored.
 *
 * Version 2 is the server that follows redirects itself and reports where
 * they ended (`finalUrl`) and the site's `favicon`. Entries written before
 * it carry neither, so a `share.google` link went on naming share.google as
 * its site for up to `TTL_MS` after the server learned better. An entry
 * from an older version is treated as expired: fetched again once, then
 * cached as usual. Version 3 decodes numeric and double-encoded HTML
 * entities, which version 2 left on screen as "&#8220;". Version 4 changes
 * nothing on the server: version 3 asked the same URL as version 2, so the
 * browser answered from its own day-long HTTP cache of the old reply and
 * filed it as version 3. The version now rides in the request (`&v=`),
 * so each bump asks the relay afresh.
 */
export const PREVIEW_CACHE_VERSION = 4

interface CachedPreview {
  preview: LinkPreview
  fetchedAt: number
  v?: number
}

function isFresh(cached: CachedPreview | undefined): cached is CachedPreview {
  return Boolean(cached && cached.v === PREVIEW_CACHE_VERSION && Date.now() - cached.fetchedAt < TTL_MS)
}

const cacheKey = (url: string) => `${PREFIX}${url}`

/** The cached preview for a URL, or the freshly fetched one if there's
 *  nothing cached (or it's past `TTL_MS`) — never throws, since a link with
 *  no preview is just a link, exactly as it was before this existed. */
export async function getLinkPreview(url: string): Promise<LinkPreview | null> {
  // A preview is fetched by a server, so asking for one publishes the URL.
  // Most links are an article and it does not matter; a signed document URL,
  // a page on a home server or a reset link is not something to hand over
  // for a thumbnail — least of all in the Nursery, which asks the moment a
  // share lands and before you have decided to keep anything at all. See
  // lib/linkPrivacy.ts. Nothing is cached either way: the answer is a
  // property of the URL, not of the network.
  if (!mayFetchPreview(url)) return null

  try {
    const cached = await get<CachedPreview>(cacheKey(url))
    if (isFresh(cached)) return cached.preview
  } catch {
    // Falls through to a live fetch.
  }

  const already = inFlight.get(url)
  if (already) return already

  const pending = fetchPreview(url).finally(() => inFlight.delete(url))
  inFlight.set(url, pending)
  return pending
}

async function fetchPreview(url: string): Promise<LinkPreview | null> {
  try {
    const preview = await previewQueue(async () => {
      // `v` is ignored by the relay; it only keeps the browser's HTTP cache
      // from answering a new version with an old version's reply.
      const res = await fetch(`/api/notion-photo-proxy?mode=link-preview&url=${encodeURIComponent(url)}&v=${PREVIEW_CACHE_VERSION}`)
      // Thrown rather than returned so the queue can recognise a 429 or a
      // transient 5xx and try again — returning null here is what made a
      // rate-limited preview fail permanently.
      if (!res.ok) throw { status: res.status }
      return (await res.json()) as LinkPreview
    })
    for (const listener of listeners) {
      try {
        listener(url, preview)
      } catch {
        // A listener's failure is its own.
      }
    }
    try {
      await set(cacheKey(url), { preview, fetchedAt: Date.now(), v: PREVIEW_CACHE_VERSION } satisfies CachedPreview)
    } catch {
      // A full or unavailable IndexedDB just means this link re-fetches
      // next time — the preview itself is still shown this time.
    }
    return preview
  } catch {
    // Offline, blocked, or out of retries. A link with no preview is just a
    // link, exactly as it was before this existed.
    return null
  }
}

/**
 * Files a preview already in hand under another URL — the real address a
 * shortened link was just rewritten to — so the card does not ask the relay
 * about the same page twice, and tells the listeners as a fresh fetch would.
 */
export async function primeLinkPreview(url: string, preview: LinkPreview): Promise<void> {
  if (!mayFetchPreview(url)) return
  for (const listener of listeners) {
    try {
      listener(url, preview)
    } catch {
      // A listener's failure is its own.
    }
  }
  try {
    await set(cacheKey(url), { preview, fetchedAt: Date.now(), v: PREVIEW_CACHE_VERSION } satisfies CachedPreview)
  } catch {
    // Fetched normally next time.
  }
}

/** Removes cached previews for links no longer on any live thing — cheap
 *  housekeeping, same pattern as `vectorCache.ts`'s `pruneVectors`. */
export async function pruneLinkPreviews(liveUrls: Iterable<string>): Promise<number> {
  const live = new Set(liveUrls)
  let removed = 0
  try {
    for (const key of await keys()) {
      if (typeof key !== 'string' || !key.startsWith(PREFIX)) continue
      const url = key.slice(PREFIX.length)
      if (!live.has(url)) {
        await del(key)
        removed++
      }
    }
  } catch {
    // Best-effort housekeeping — never worth surfacing.
  }
  return removed
}
