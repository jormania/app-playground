// Rediscovery: ways back into older delights that don't need you to remember what to
// search for. Pure functions over the entry list (plus the local "last opened" map), so
// every choice is reproducible and testable.
//
// Deliberately absent: streaks, counts of days missed, scores, "best" anything. Where a
// number appears it describes ("in 6 delights"), it never grades. Observations compare
// what was noticed, never whether a period was better or worse.
import { foldText } from '../shared/text'
import { keyToDate, todayKey } from './dates.js'
import { terms } from './connections.js'

// A small seeded generator, so "today's" picks stay put through the day and change
// tomorrow, instead of reshuffling on every render.
export function seeded(seedText) {
  let h = 2166136261
  for (const ch of String(seedText)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return () => {
    h += 0x6D2B79F5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pick(list, n, rand) {
  const pool = [...list]
  const out = []
  while (pool.length && out.length < n) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0])
  return out
}

const dated = (entries) => (entries || []).filter(e => e && e.date && keyToDate(e.date))

/** One delight at random, never `exceptId` when there is another to give. */
export function randomDelight(entries, rand = Math.random, exceptId = null) {
  const list = dated(entries)
  const pool = list.length > 1 ? list.filter(e => e.id !== exceptId) : list
  return pool.length ? pool[Math.floor(rand() * pool.length)] : null
}

/** This calendar month in earlier years, newest year first. */
export function thisMonthBefore(entries, today = todayKey()) {
  const month = today.slice(5, 7)
  const year = today.slice(0, 4)
  return dated(entries)
    .filter(e => e.date.slice(5, 7) === month && e.date.slice(0, 4) < year)
    .sort((a, b) => b.date.localeCompare(a.date))
}

/**
 * Delights older than `minAgeDays` that haven't been opened here for a long time (or
 * ever, since this device began keeping track). `seen` is { id: ISO time last opened }.
 * Today's selection is seeded by the date.
 */
export function forgotten(entries, seen = {}, { today = todayKey(), minAgeDays = 180, staleDays = 365, n = 3 } = {}) {
  const now = keyToDate(today)
  const ageOf = (key) => (now - keyToDate(key)) / 86400000
  const pool = dated(entries).filter(e => {
    if (ageOf(e.date) < minAgeDays) return false
    const last = seen[e.id]
    return !last || (now - new Date(last)) / 86400000 > staleDays
  })
  return pick(pool, n, seeded(`forgotten:${today}`))
}

/** The last `n` delights opened on this device, newest first. */
export function recentlyOpened(entries, seen = {}, n = 6) {
  const byId = new Map(dated(entries).map(e => [e.id, e]))
  return Object.entries(seen)
    .filter(([id]) => byId.has(id))
    .sort((a, b) => String(b[1]).localeCompare(String(a[1])))
    .slice(0, n)
    .map(([id]) => byId.get(id))
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
function period(key) {
  const d = keyToDate(key)
  return d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : ''
}
export function span(first, last) {
  if (!first) return ''
  const a = period(first), b = period(last)
  return a === b ? a : `${a} – ${b}`
}

/**
 * Recurring motifs: what keeps coming back. Two kinds, never a fixed taxonomy — your own
 * tags (seen in at least 2 delights), and words from the text that recur in at least
 * `minCount` delights across at least two different months (the second rule keeps one
 * busy week from looking like a theme). Words already used as a tag are folded into that
 * tag. Ranked by how many delights, then how long a stretch of time they cover.
 */
export function motifs(entries, { minCount = 3, limit = 16 } = {}) {
  const list = dated(entries)
  const n = list.length
  const tags = new Map()
  const words = new Map()
  const note = (map, key, label, e) => {
    const m = map.get(key) || { label, ids: new Set(), months: new Set(), first: e.date, last: e.date }
    m.ids.add(e.id)
    m.months.add(e.date.slice(0, 7))
    if (e.date < m.first) m.first = e.date
    if (e.date > m.last) m.last = e.date
    map.set(key, m)
  }
  for (const e of list) {
    for (const t of e.tags || []) note(tags, foldText(t), t, e)
    for (const w of new Set(terms(`${e.title || ''} ${e.entry || ''}`))) note(words, w, w, e)
  }
  const out = []
  for (const [, m] of tags) if (m.ids.size >= 2) out.push({ kind: 'tag', label: m.label, count: m.ids.size, first: m.first, last: m.last })
  const maxShare = Math.max(minCount, Math.floor(n / 3)) // a word in most delights is texture, not a theme
  for (const [key, m] of words) {
    if (tags.has(key) || m.ids.size < minCount || m.ids.size > maxShare || m.months.size < 2) continue
    out.push({ kind: 'word', label: m.label, count: m.ids.size, first: m.first, last: m.last })
  }
  const stretch = (m) => keyToDate(m.last) - keyToDate(m.first)
  return out.sort((a, b) => b.count - a.count || stretch(b) - stretch(a) || a.label.localeCompare(b.label)).slice(0, limit)
}

/**
 * A few plain observations about the journal, each a sentence and the filter that shows
 * its evidence. Descriptive only:
 * - lately: words in at least 3 delights of the last 90 days that were rare before.
 * - people across seasons: someone who appears in at least three different seasons.
 * - a returning motif: a tag or word first noticed over a year ago and noticed again
 *   in the last 60 days.
 */
export function observations(entries, { today = todayKey(), limit = 3 } = {}) {
  const list = dated(entries)
  if (list.length < 8) return []
  const now = keyToDate(today)
  const age = (key) => (now - keyToDate(key)) / 86400000
  const out = []

  const recent = list.filter(e => age(e.date) <= 90)
  const before = list.filter(e => age(e.date) > 90)
  if (recent.length >= 5 && before.length >= 5) {
    const count = (xs) => {
      const m = new Map()
      for (const e of xs) for (const w of new Set(terms(`${e.title || ''} ${e.entry || ''}`))) m.set(w, (m.get(w) || 0) + 1)
      return m
    }
    const r = count(recent), b = count(before)
    const rising = [...r].filter(([w, k]) => k >= 3 && (b.get(w) || 0) / before.length < 0.5 * (k / recent.length))
      .sort((x, y) => y[1] - x[1]).slice(0, 2)
    for (const [w, k] of rising) {
      const was = b.get(w) || 0
      out.push({
        kind: 'lately',
        text: `Lately “${w}” turns up in ${k} delights; in the ${before.length} before them, ${was === 0 ? 'never' : was === 1 ? 'once' : `${was} times`}.`,
        query: w,
      })
    }
  }

  const season = (key) => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][keyToDate(key).getMonth()]
  const people = new Map()
  for (const e of list) for (const p of e.people || []) {
    const m = people.get(p) || { seasons: new Set(), count: 0 }
    m.seasons.add(season(e.date)); m.count++
    people.set(p, m)
  }
  const wide = [...people].filter(([, m]) => m.seasons.size >= 3).sort((a, b) => b[1].count - a[1].count)[0]
  if (wide) {
    const [name, m] = wide
    const s = ['spring', 'summer', 'autumn', 'winter'].filter(x => m.seasons.has(x))
    out.push({ kind: 'person', text: `${name} appears in ${m.count} delights, across ${s.slice(0, -1).join(', ')} and ${s.at(-1)}.`, query: `@${/\s/.test(name) ? `"${name}"` : name}` })
  }

  const back = motifs(list, { minCount: 2, limit: 40 }).find(m => age(m.first) > 365 && age(m.last) <= 60)
  if (back) {
    out.push({
      kind: 'returning',
      text: `${back.kind === 'tag' ? `#${back.label}` : `“${back.label}”`} was first noticed in ${span(back.first, back.first)}, and again recently.`,
      query: back.kind === 'tag' ? `#${/\s/.test(back.label) ? `"${back.label}"` : back.label}` : back.label,
    })
  }
  return out.slice(0, limit)
}

/**
 * The thread behind a tag or a person: how many delights, the stretch of time they cover,
 * and who and what most often appears alongside — the knowledge map read as a list.
 */
export function thread(entries, { tag = null, person = null } = {}) {
  const key = foldText(tag ?? person ?? '')
  if (!key) return null
  const field = tag != null ? 'tags' : 'people'
  const hits = dated(entries).filter(e => (e[field] || []).some(v => foldText(v) === key)).sort((a, b) => a.date.localeCompare(b.date))
  if (!hits.length) return null
  const tally = (f) => {
    const m = new Map()
    for (const e of hits) for (const v of e[f] || []) if (foldText(v) !== key || f !== field) m.set(v, (m.get(v) || 0) + 1)
    return [...m].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([name, count]) => ({ name, count }))
  }
  return {
    count: hits.length,
    first: hits[0].date,
    last: hits.at(-1).date,
    years: new Set(hits.map(e => e.date.slice(0, 4))).size,
    people: tally('people'),
    tags: tally('tags'),
  }
}
