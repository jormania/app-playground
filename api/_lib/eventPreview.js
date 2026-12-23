// What a page says about its own event, for Wanderlist's "paste a link": the name, day, hour, place and
// price it publishes as schema.org data (iabilet, Eventbook, mystage and most ticket sites do). Nothing is
// guessed from the prose: a page without that data gives its title and nothing else.
import { eventNodes } from './marquee/jsonld.js'
import { localParts, parseIsoDateTime, slug, textOf } from './marquee/shared.js'

const KIND = [
  [/music/i, 'concert'], [/theater|dance|comedy/i, 'play'], [/screening/i, 'movie'], [/exhibition|visualarts/i, 'art'], [/literary|education/i, 'culture'],
]
const PATH_KIND = [[/\/(film|filme|movie)s?\//i, 'movie'], [/\/(concert|concerte|music)\//i, 'concert'], [/\/(spectacole|teatru|theater|theatre)\//i, 'play'], [/\/(expozitii|expozitie|exhibitions?)\//i, 'art']]

/** Day and hour in Bucharest. An hour of exactly midnight is how some sites write "no hour". */
function when(raw) {
  const text = String(raw ?? '')
  const zoned = /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(text) ? localParts(text) : { date: null }
  const { date, time } = zoned.date ? zoned : parseIsoDateTime(text)
  return { date, time: time === '00:00' ? null : time }
}

const pathOf = (url, base) => { try { return new URL(url, base).pathname.replace(/\/+$/, '') } catch { return null } }
const nameOf = (node) => textOf(node.name)
const nextDay = (key) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) }

function placeOf(node) {
  const at = [].concat(node.location ?? [])[0]
  if (!at) return { venue: null, address: null }
  if (typeof at === 'string') return { venue: textOf(at) || null, address: null }
  const a = at.address
  const street = textOf(typeof a === 'string' ? a : a?.streetAddress).replace(/,?\s*\b\d{6}\b/, '').trim()
  const city = a && typeof a === 'object' ? textOf(a.addressLocality) : ''
  const address = [street, slug(street).includes(slug(city)) ? '' : city].filter(Boolean).join(', ')
  return { venue: textOf(at.name) || null, address: address || null }
}

function priceOf(node) {
  const prices = [].concat(node.offers ?? []).filter((o) => o && (!o.priceCurrency || /^(ron|lei)$/i.test(o.priceCurrency)))
    .map((o) => o.lowPrice ?? o.price).filter((p) => p != null && String(p).trim() !== '').map(Number).filter((n) => Number.isFinite(n) && n > 0) // a 0 is as often "no price yet" as free
  return prices.length ? Math.min(...prices) : null
}

/**
 * The one event a page is about, or null when it has none or is a listing of several.
 * `date` and `time` are given only when there is a single day to go; a run has `until`, its last day, and
 * `dates`, how many days ahead it lists.
 */
export function eventPreview(html, pageUrl, today = localParts(new Date()).date) {
  const nodes = eventNodes(html).filter((n) => nameOf(n))
  const here = pathOf(pageUrl.href, pageUrl)
  const names = new Set(nodes.map((n) => slug(nameOf(n))))
  const main = (here ? nodes.find((n) => typeof n.url === 'string' && pathOf(n.url, pageUrl) === here) : null) ?? (names.size === 1 ? nodes[0] : null)
  if (!main) return null
  const all = nodes.filter((n) => slug(nameOf(n)) === slug(nameOf(main)))
  const starts = all.map((n) => when(n.startDate)).filter((w) => w.date)
  const ahead = starts.filter((w) => w.date >= today)
  const days = [...new Set(ahead.map((w) => w.date))].sort()
  const ends = all.map((n) => when(n.endDate).date).filter(Boolean)
  const last = [...ends, ...starts.map((w) => w.date)].sort().at(-1) ?? null
  const over = last !== null && last < today
  // A concert that ends after midnight is still one evening.
  const single = days.length === 1 && starts.every((w) => w.date === days[0]) && last <= nextDay(days[0])
  const { venue, address } = placeOf(main)
  const types = [].concat(main['@type'] ?? []).join(' ')
  let name = nameOf(main)
  if (venue && name.toLowerCase().endsWith(` la ${venue.toLowerCase()}`)) name = name.slice(0, -(venue.length + 4))
  const hours = new Set(ahead.map((w) => w.time))
  return {
    name,
    description: textOf(main.description) || null,
    venue,
    address,
    category: KIND.find(([re]) => re.test(types))?.[1] ?? PATH_KIND.find(([re]) => re.test(`${here}/`))?.[1] ?? null,
    price: main.isAccessibleForFree === true ? 0 : priceOf(main),
    date: single ? days[0] : null,
    // Two sittings on one evening: which is yours to say.
    time: single && hours.size === 1 ? ahead[0].time : null,
    until: over ? null : single ? days[0] : last,
    dates: days.length,
    over,
  }
}
