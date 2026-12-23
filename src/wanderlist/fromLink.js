// "Paste a link": what the page says about its own event, as fields for a new item. The relay reads the
// page (api/notion-photo-proxy.js, `event=1`); nothing here guesses, and only empty fields are filled.
import { splitPlace } from './sections.js'
import { foldText } from './search.js'

/** The page's preview, or null if it couldn't be read. */
export async function readLink(url) {
  try {
    const res = await fetch(`/api/notion-photo-proxy?mode=link-preview&event=1&url=${encodeURIComponent(url)}`)
    if (!res.ok) return null
    const page = await res.json()
    return page?.event || page?.title ? page : null
  } catch { return null }
}

const brief = (text) => {
  const t = String(text ?? '').trim()
  return t.length <= 400 ? t : `${t.slice(0, 400).replace(/\s+\S*$/, '')}…`
}

/** `{ name, description, category, place, placeUrl, cost, free, plannedDate, plannedTime, dateExpiring }`, each only if the
 *  page says it. A place you already have on the list is written the way you have it. */
export function fieldsFrom(page, entries = []) {
  const e = page.event
  if (!e) return { name: page.title || '', description: brief(page.description) }
  const known = e.venue && entries.find((x) => x.place && foldText(splitPlace(x.place)?.name || x.place) === foldText(e.venue))
  return {
    name: e.name,
    description: brief(e.description),
    category: e.category,
    place: known ? known.place : [e.venue, e.address].filter(Boolean).join(', '),
    placeUrl: known ? known.placeUrl || '' : '',
    free: e.price === 0,
    cost: e.price > 0 ? String(Math.round(e.price)) : '',
    plannedDate: e.date ?? '',
    plannedTime: e.time ?? '',
    dateExpiring: e.until ?? '',
  }
}
