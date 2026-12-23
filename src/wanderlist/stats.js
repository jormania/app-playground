// Pure stats over the active backlog. Deliberately forward-looking: attended items carry
// no weight here at all — once you've gone, it drops out of the picture entirely, same as
// it does everywhere else in the app. Ordered by nature: backlog shape & near-term
// forecast first, then the motifs (Category / Tags / Place), each a frequency heatmap you
// can tap straight into a filtered search — same gesture as a chip on an entry itself.
//
// What you have been to is counted apart, in `computeBeen`.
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

const inNextDays = (dateKey, today, days) => {
  if (!dateKey) return false
  const n = daysUntil(dateKey, today)
  return n != null && n >= 0 && n <= days
}

/**
 * Where you have been: how often, where, and what it cost, from the items marked attended.
 *
 * `spent` is only what the items say, so it is a minimum: `unpriced` counts those with neither a price nor
 * "free". A visit is dated by its planned day; the ones without are in every figure but the months.
 */
export function computeBeen(entries, today = todayKey()) {
  const been = (entries || []).filter(e => e?.attended)
  const isFree = (e) => (e.tags || []).includes('free') || (e.cost != null && e.cost !== '' && Number(e.cost) === 0)
  const lei = (e) => (isFree(e) ? 0 : Number(e.cost) || 0)
  const dayOf = (e) => (e.plannedDate && e.plannedDate <= today ? e.plannedDate : null)
  const group = (list, keyOf, nameOf) => {
    const out = new Map()
    for (const e of list) {
      const key = keyOf(e)
      if (!key) continue
      const g = out.get(key) ?? { key, name: nameOf(e), count: 0, spent: 0 }
      out.set(key, { ...g, count: g.count + 1, spent: g.spent + lei(e) })
    }
    return [...out.values()]
  }
  const placeName = (e) => { const p = splitPlace(e.place); return p?.name || p?.address || e.place || '' }
  const byMonth = new Map(group(been.filter(dayOf), e => dayOf(e).slice(0, 7), () => '').map(g => [g.key, g]))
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
    spent: been.reduce((sum, e) => sum + lei(e), 0),
    priced: been.filter(e => lei(e) > 0).length,
    free: been.filter(isFree).length,
    unpriced: been.filter(e => !isFree(e) && !lei(e)).length,
    undated: been.filter(e => !dayOf(e)).length,
    months,
    kinds: group(been, e => e.category, e => e.category).sort(often),
    places: group(been, e => foldText(placeName(e)), placeName).filter(p => p.count > 1).sort(often).slice(0, 8),
  }
}

export function computeStats(entries, today = todayKey()) {
  const active = (entries || []).filter(e => e && !e.attended)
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
    topPlaces: rankCounts(active, e => (e.place ? [e.place] : [])),
  }
}
