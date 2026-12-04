// Shared helper for reading a Notion Photo property's bytes in the browser.
// Notion's signed file URL sends no CORS headers — fine for the <img> tag
// that already renders it in the app, useless for a direct fetch() to read
// the bytes. Routes through /api/notion-photo-proxy instead: a
// server-to-server fetch has no CORS restriction, and same-origin means the
// browser can read what comes back. Used by share.js (attaching to a native
// share/clipboard write) and exportHtml.js (embedding as a data URI in the
// exported file). Any failure (offline, an expired signed URL, the proxy
// itself erroring) resolves to null rather than throwing — callers treat a
// missing photo as "just proceed without it," never an error.
//
// The relay allows 20 calls per 10 s per visitor (api/_shared.js). A 429 is waited out
// and retried (`retries` times, doubling from `backoffMs`) rather than read as "no photo":
// the export used to fire every photo at once and silently lose all but the first twenty.
export async function fetchPhotoBlob(url, { retries = 0, backoffMs = 1500, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (!url) return null
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`/api/notion-photo-proxy?url=${encodeURIComponent(url)}`)
      if (res.status === 429 && attempt < retries) { await sleep(backoffMs * 2 ** attempt); continue }
      if (!res.ok) return null
      return await res.blob()
    } catch {
      return null
    }
  }
}
