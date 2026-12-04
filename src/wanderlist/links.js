// Shared helpers for the two "open something external" affordances that recur across
// the list row, detail view, and calendar agenda: the Place pin (opens Maps) and the
// Tickets badge (opens ticket/registration files).

// http(s) only: what an Open button can actually open.
export function isWebUrl(s) {
  try { const u = new URL(s); return (u.protocol === 'https:' || u.protocol === 'http:') && Boolean(u.hostname) } catch { return false }
}

// A stored link made safe to put in an href. The editor only saves full http(s)
// addresses, but rows are also written by Radar-B, Claude and Notion itself: a bare
// "example.com" there would otherwise open as a path inside this app, and anything
// that isn't a web address (javascript:, a typo with spaces) gets no button at all.
export function safeHref(raw) {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return null
  if (isWebUrl(s)) return s
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(s) && isWebUrl(`https://${s}`)) return `https://${s}`
  return null
}

// Best-effort Maps link for a place: prefer the resolved placeUrl (set when the entry
// was created via Google Places autocomplete); fall back to a plain Maps search by name
// for places that were typed as free text and never got a resolved link.
export function mapsLink(place, placeUrl) {
  const resolved = safeHref(placeUrl)
  if (resolved) return resolved
  if (!place) return null
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
}

// Tickets on file: exactly one has an obvious target, so open it directly. More than
// one has no single "the" ticket to jump to, so open the entry instead — its detail
// view already lists every ticket, each individually clickable.
export function openTickets(entry, onOpen) {
  const tickets = entry?.tickets || []
  if (tickets.length === 1) window.open(tickets[0].url, '_blank', 'noopener')
  else if (tickets.length > 1) onOpen?.(entry)
}
