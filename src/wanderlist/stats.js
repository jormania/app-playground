// Pure stats over the active backlog. Deliberately forward-looking: attended and skipped items carry
// no weight here at all — once you've gone, it drops out of the picture entirely, same as
// it does everywhere else in the app. Ordered by nature: backlog shape & near-term
// forecast first, then the motifs (Category / Tags / Place), each a frequency heatmap you
// can tap straight into a filtered search — same gesture as a chip on an entry itself.
//
// What you have been to is counted apart, in `computeBeen`.
import { isClosed } from '../shared/findings.js'
import { daysUntil, todayKey, isPastExpired } from './dates.js'
import { splitPlace } from './sections.js'
import { foldText } from './search.js'

// Every distinct value `getValues` pulls out of an entry, ranked by count (most-frequent
// first, ties alphabetical). Returns ALL of them — the Stats panel renders these as a
// frequency heatmap, so nothing is sliced off.
function rankCounts(entries, getValues) {
  const counts = new Map()
  for (const e of entries) {
    for (const name of getValues(e) || []) counts.set(name, (counts.get(name) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }))
}

// Places by the venue's name alone, folded, as Where you've been counts them: one venue's address is written
// several ways, and a name with its whole address made the Stats card a wall of text (2026-12-30).
function rankPlaces(entries) {
  const counts = new Map()
  for (const e of entries) {
    if (!e.place) continue
    const p = splitPlace(e.place)
    const name = p?.name || p?.address || e.place
    const key = foldText(name)
    const g = counts.get(key) ?? { name, count: 0 }
    counts.set(key, { ...g, count: g.count + 1 })
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

const inNextDays = (dateKey, today, days) => {
  if (!dateKey) return false
  const n = daysUntil(dateKey, today)
  return n != null && n >= 0 && n <= days
}

/** Nothing to pay: tagged so, or listed at 0. */
export const isFree = (e) => (e.tags || []).includes('free') || (e.cost != null && e.cost !== '' && Number(e.cost) === 0)

/** Until this day Attended was also the only way to clear what you never went to. */
const SKIPPED_SINCE = '2026-12-24'

/** Attended, with nothing said about it yet: the ones with a listed price first, then the latest. Something free is
 *  asked about only from before Skipped existed, for whether you went; there is no sum to ask of a newer one. */
export function toReview(entries) {
  const priced = (e) => (Number(e.cost) > 0 ? 1 : 0)
  const day = (e) => e.plannedDate || e.dateExpiring || e.dateAdded || ''
  return (entries || []).filter(e => e?.attended && e.paid == null && (!isFree(e) || (e.plannedDate || e.dateAdded || '') < SKIPPED_SINCE)).sort((a, b) => priced(b) - priced(a) || day(b).localeCompare(day(a)))
}

/**
 * Where you have been: how often, where, and what you paid.
 *
 * Only `paid` is money spent. `cost` is what one ticket was listed at, which says neither that you bought it nor
 * how many. `spent` is everything closed: what you attended, and what you paid for and skipped (`missed`, in it
 * and also told apart). `ahead` is what is paid for something still open, and is not in it. `unnoted` counts what
 * nobody has said anything about. A visit is dated by its planned day; the ones without are in no month.
 */
export function computeBeen(entries, today = todayKey()) {
  const all = (entries || []).filter(Boolean)
  const lei = (e) => Number(e.paid) || 0
  const sum = (list) => ({ count: list.length, lei: list.reduce((n, e) => n + lei(e), 0) })
  const been = all.filter(e => e.attended)
  const missed = all.filter(e => e.skipped && lei(e) > 0)
  const counted = [...been, ...missed]
  // Closed ahead of its day (a ticket you won't use), it belongs to now.
  const dayOf = (e) => (e.plannedDate > today ? today : e.plannedDate || null)
  // Times are the ones you went; the money of one you skipped still counts.
  const group = (list, keyOf, nameOf) => {
    const out = new Map()
    for (const e of list) {
      const key = keyOf(e)
      if (!key) continue
      const g = out.get(key) ?? { key, name: nameOf(e), count: 0, spent: 0 }
      out.set(key, { ...g, count: g.count + (e.attended ? 1 : 0), spent: g.spent + lei(e) })
    }
    return [...out.values()]
  }
  const placeName = (e) => { const p = splitPlace(e.place); return p?.name || p?.address || e.place || '' }
  const byMonth = new Map(group(counted.filter(dayOf), e => dayOf(e).slice(0, 7), () => '').map(g => [g.key, g]))
  // Every month from the first, the empty ones too, up to a year back.
  const months = []
  const first = [...byMonth.keys()].sort()[0]
  for (let [y, m] = today.split('-').map(Number), i = 0; first && i < 12; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    if (key < first) break
    months.push({ key, count: 0, spent: 0, ...byMonth.get(key) })
    if (--m === 0) { m = 12; y-- }
  }
  const often = (a, b) => b.count - a.count || b.spent - a.spent || a.name.localeCompare(b.name)
  return {
    count: been.length,
    spent: sum(counted).lei,
    missed: sum(missed),
    ahead: sum(all.filter(e => !isClosed(e) && lei(e) > 0)),
    unnoted: been.filter(e => e.paid == null && !isFree(e)).length,
    undated: counted.filter(e => !dayOf(e)).length,
    months,
    kinds: group(counted, e => e.category, e => e.category).sort(often),
    places: group(been, e => foldText(placeName(e)), placeName).filter(p => p.count > 1).sort(often).slice(0, 8),
  }
}

/** A closed visit's day for the money: its planned day, or today when it was closed ahead of it. */
const spentDay = (e, today) => (e.plannedDate > today ? today : e.plannedDate || null)
const paidLei = (e) => Number(e?.paid) || 0

/**
 * One month's money, for the line beside the calendar's month (2026-12-30). `spent` is what was paid for what
 * you went to or skipped that month, as `computeBeen` counts it; `booked` is what is already paid for something
 * still open whose planned day is in that month. Either can be 0; the line says nothing then.
 */
export function moneyForMonth(entries, monthKey, today = todayKey()) {
  let spent = 0
  let booked = 0
  for (const e of entries || []) {
    if (!e || !paidLei(e)) continue
    if (e.attended || e.skipped) { if (spentDay(e, today)?.startsWith(monthKey)) spent += paidLei(e) }
    else if (e.plannedDate?.startsWith(monthKey)) booked += paidLei(e)
  }
  return { spent, booked }
}

/**
 * Ahead: what is already paid for things still open, by the month they are planned in, from this month on.
 * `undated` is what is paid for with no day yet, so it is in no month.
 */
export function computeAhead(entries, today = todayKey()) {
  const open = (entries || []).filter(e => e && !isClosed(e) && paidLei(e) > 0)
  const thisMonth = today.slice(0, 7)
  const byMonth = new Map()
  let undated = 0
  for (const e of open) {
    const key = e.plannedDate ? (e.plannedDate.slice(0, 7) < thisMonth ? thisMonth : e.plannedDate.slice(0, 7)) : null
    if (!key) { undated += 1; continue }
    const g = byMonth.get(key) ?? { key, count: 0, spent: 0 }
    byMonth.set(key, { ...g, count: g.count + 1, spent: g.spent + paidLei(e) })
  }
  return { months: [...byMonth.values()].sort((a, b) => a.key.localeCompare(b.key)), undated }
}

/**
 * What one outing costs, by category: what you went to and said what you paid for, and what was free (an outing
 * too, at 0). One with no amount noted says nothing and is left out. Kinds gone to fewer than twice say nothing worth averaging.
 */
export function perOuting(entries) {
  const out = new Map()
  for (const e of entries || []) {
    if (!e?.attended || !e.category || (e.paid == null && !isFree(e))) continue
    const g = out.get(e.category) ?? { key: e.category, name: e.category, count: 0, spent: 0 }
    out.set(e.category, { ...g, count: g.count + 1, spent: g.spent + paidLei(e) })
  }
  return [...out.values()].filter(g => g.count > 1).map(g => ({ ...g, average: g.spent / g.count }))
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name))
}

export function computeStats(entries, today = todayKey()) {
  const active = (entries || []).filter(e => e && !isClosed(e))
  const total = active.length
  if (total === 0) {
    return {
      total: 0, expiringSoon: 0, needsAttention: 0, plannedSoon: 0, noDeadline: 0, withTickets: 0,
      nextUp: null, topCategories: [], topTags: [], topPlaces: [],
    }
  }

  const expiringSoon = active.filter(e => inNextDays(e.dateExpiring, today, 7)).length
  const needsAttention = active.filter(e => isPastExpired(e, today)).length
  const plannedSoon = active.filter(e => inNextDays(e.plannedDate, today, 7)).length
  const noDeadline = active.filter(e => !e.dateExpiring).length
  const withTickets = active.filter(e => e.tickets?.length > 0).length

  // The single soonest still-open deadline (today or later) — a concrete pointer at what
  // to act on next. Already-past deadlines surface via "needs attention" instead.
  const upcoming = active
    .filter(e => e.dateExpiring && daysUntil(e.dateExpiring, today) >= 0)
    .sort((a, b) => daysUntil(a.dateExpiring, today) - daysUntil(b.dateExpiring, today))
  const nextUp = upcoming[0]
    ? { name: upcoming[0].name || 'Untitled', days: daysUntil(upcoming[0].dateExpiring, today) }
    : null

  return {
    total,
    expiringSoon,
    needsAttention,
    plannedSoon,
    noDeadline,
    withTickets,
    nextUp,
    topCategories: rankCounts(active, e => (e.category ? [e.category] : [])),
    topTags: rankCounts(active, e => e.tags || []),
    topPlaces: rankPlaces(active),
  }
}

const WEEK = 7

/**
 * The Stats page (2026-12-30), in the order it is read: the week first, then the list you keep, then where you
 * have been, then the money. This is the first two; `computeBeen`, `moneyForMonth`, `computeAhead` and
 * `perOuting` are the rest.
 *
 * - `week`: what is planned in the next seven days, today included, going first within a day, then by hour.
 * - `closing`: what is still open and ends in those seven days without being planned for one of them.
 * - `late`: open things whose planned day or last day is already behind them, to clear up.
 * - `elsewhere`: what Radar-B and Marquee hold for the same seven days and you have not kept (their ledgers);
 *   `good` is Radar-B's recommended. Empty when the other two have not been opened on this device.
 * - `list`: the backlog's shape; `kinds`, `places` and `tags` rank what is open.
 */
export function computeOverview(entries, today = todayKey(), { radar = [], marquee = [] } = {}) {
  const active = (entries || []).filter(e => e && !isClosed(e))
  const inWeek = (key) => { const n = key ? daysUntil(key, today) : null; return n != null && n >= 0 && n < WEEK }
  const week = active.filter(e => inWeek(e.plannedDate))
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || Number(Boolean(b.going)) - Number(Boolean(a.going))
      || (a.plannedTime || '99').localeCompare(b.plannedTime || '99') || (a.name || '').localeCompare(b.name || ''))
  const closing = active.filter(e => inWeek(e.dateExpiring) && !inWeek(e.plannedDate))
    .sort((a, b) => a.dateExpiring.localeCompare(b.dateExpiring) || (a.name || '').localeCompare(b.name || ''))
  const late = active.filter(e => isPastExpired(e, today) || (e.plannedDate && daysUntil(e.plannedDate, today) < 0)).length
  const ahead = (items) => items.filter(i => !i.kept && (i.dates || []).some(inWeek))
  const onRadar = ahead(radar)
  return {
    week,
    closing,
    late,
    elsewhere: { radar: { count: onRadar.length, good: onRadar.filter(i => i.good).length }, marquee: { count: ahead(marquee).length } },
    list: {
      open: active.length,
      going: active.filter(e => e.going).length,
      ideas: active.filter(e => !e.plannedDate && !e.dateExpiring).length,
      tickets: active.filter(e => e.tickets?.length > 0).length,
    },
    kinds: rankCounts(active, e => (e.category ? [e.category] : [])),
    places: rankPlaces(active),
    tags: rankCounts(active, e => e.tags || []),
  }
}
