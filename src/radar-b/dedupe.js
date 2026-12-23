// Structural deduplication + provenance-preserving merge.
//
// The SEMANTIC half of dedupe happens upstream, in /recommend in Bucharest: it can
// read two articles and know they mean the same exhibition. What's left for the app
// is the structural half — the same event arriving across refresh runs, from the
// Radar database, from the Suggested-events page, and from Wanderlist's Findings.
// That half is deterministic, so it lives here, pure and tested.
//
// The governing bias: WHEN IN DOUBT, KEEP SEPARATE. Two cards for one event is a
// mild annoyance. One card that swallowed a different event hides something real.

import { trustScore, uniq, CONFIDENCE_RANK } from './model.js'
import { dayOf, dayKey, formatTime, isDateTime } from './dates.js'

// Romanian + English filler that carries no identity. Dropped before comparing, so
// "Expoziția «Lumina»" and "Lumina — expoziție" recognise each other.
const STOP_WORDS = new Set([
  'la', 'le', 'lui', 'de', 'din', 'cu', 'si', 'in', 'pe', 'un', 'o', 'al', 'ale', 'a',
  'the', 'and', 'at', 'of', 'in', 'on', 'with', 'for',
  'expozitia', 'expozitie', 'concert', 'concertul', 'spectacol', 'spectacolul',
  'eveniment', 'evenimentul', 'festival', 'festivalul', 'lansare', 'lansarea',
  'proiectie', 'proiectia', 'vernisaj', 'vernisajul', 'live', 'show',
])

/** Fold diacritics, punctuation and case away so Romanian text compares sanely.
 *  `ș`/`ş` and `ț`/`ţ` both exist in the wild (comma-below vs cedilla) and are the
 *  single most common reason two copies of one title fail to match. */
export function fold(text) {
  return String(text ?? '')
    .normalize('NFD')
    // Strip combining marks: U+0300–U+036F plus comma-below (U+0326) and
    // cedilla (U+0327), which is what `ș`/`ş` and `ț`/`ţ` decompose to.
    .replace(/[\u0300-\u036f\u0326\u0327]/g, '')
    .toLowerCase()
    .replace(/[«»""''`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function tokens(text) {
  return fold(text).split(' ').filter((t) => t.length > 1 && !STOP_WORDS.has(t))
}

/** Token-set overlap (Jaccard-ish, biased toward the shorter title so a long
 *  editorial headline still matches the bare event name inside it). */
export function titleSimilarity(a, b) {
  const ta = new Set(tokens(a))
  const tb = new Set(tokens(b))
  if (!ta.size || !tb.size) return 0
  let shared = 0
  for (const t of ta) if (tb.has(t)) shared += 1
  return shared / Math.min(ta.size, tb.size)
}

/** Venue names vary wildly ("ARCUB", "ARCUB — Hanul Gabroveni"), so containment
 *  counts as a match. Returns null when either side is unknown — an ABSENT venue
 *  must not read as a disagreement, only as no evidence either way. */
export function venueSimilarity(a, b) {
  const fa = fold(a)
  const fb = fold(b)
  if (!fa || !fb) return null
  if (fa === fb || fa.includes(fb) || fb.includes(fa)) return 1
  return titleSimilarity(a, b)
}

// The Bucharest day a value falls on, as 'YYYY-MM-DD'. This used to be a string
// slice, which put a start stored in UTC on the wrong day after 21:00/22:00 —
// and so failed to merge it with the same event written in local time.
function dayKeyOf(iso) {
  const d = dayOf(iso)
  return d ? dayKey(d) : null
}

/** Do two events' date ranges touch? Undated events return null (no evidence),
 *  same as venues. A single-day event is treated as the range [start, start]. */
export function dateOverlap(a, b) {
  const aStart = dayKeyOf(a.start)
  const bStart = dayKeyOf(b.start)
  if (!aStart || !bStart) return null
  const aEnd = dayKeyOf(a.end) || aStart
  const bEnd = dayKeyOf(b.end) || bStart
  return aStart <= bEnd && bStart <= aEnd
}

const TITLE_FLOOR = 0.6
const MATCH_THRESHOLD = 0.72

/** Score how likely two events are the same underlying thing, 0..1.
 *  A hard `key` match short-circuits to 1 — that's the skill's own stable slug. */
export function similarity(a, b) {
  if (a.key && b.key && a.key === b.key) return 1

  const title = titleSimilarity(a.name, b.name)
  // Title is the necessary condition. Nothing else can rescue two different names:
  // "Jazz in the Park" and "Street Delivery" at the same venue on the same night
  // are two events, and a venue+date match must never be allowed to merge them.
  if (title < TITLE_FLOOR) return 0

  const venue = venueSimilarity(a.venue, b.venue)
  const dates = dateOverlap(a, b)

  // A confident disagreement on either axis is disqualifying: same name, different
  // venue is a touring show; same name, non-overlapping dates is a repeat run.
  if (venue !== null && venue < 0.5) return 0
  if (dates === false) return 0

  // Weight the axes we actually have evidence for, so a title-only pair can still
  // match on a strong enough title while a title+venue+date pair matches easily.
  let score = title * 0.6
  let weight = 0.6
  if (venue !== null) { score += venue * 0.25; weight += 0.25 }
  if (dates !== null) { score += (dates ? 1 : 0) * 0.15; weight += 0.15 }
  return score / weight
}

export function isSameEvent(a, b) {
  return similarity(a, b) >= MATCH_THRESHOLD
}

/** Merge a cluster into one event. Each field is taken from the highest-trust
 *  member that actually has it, and `fieldOrigins` records WHICH member won —
 *  so a merged record stays inspectable instead of becoming opaque.
 *
 *  A field's origin is the RECORD it came from (a Radar row, your Wanderlist
 *  entry), with that record's confidence and the sources behind it — never one
 *  source picked out of the record's list. A Radar row is the skill's synthesis
 *  of every mention it read; when it lists three sources, nothing says which of
 *  them supplied the venue, and crediting the first one (as this used to) could
 *  name an editorial source as confirming a detail it never printed.
 *
 *  `fieldConflicts` keeps the values that LOST, when they genuinely disagree
 *  (another day, another time, another venue, another price, another page), so
 *  a discrepancy is inspectable in the detail view rather than silently resolved. */
export function mergeCluster(cluster) {
  const ordered = [...cluster].sort((a, b) => trustScore(b) - trustScore(a))
  const base = ordered[0]
  const merged = { ...base }
  const fieldOrigins = {}

  const FIELDS = ['name', 'start', 'end', 'hasTime', 'venue', 'address', 'area', 'category',
    'summary', 'cost', 'link', 'tickets', 'image', 'organizer']

  for (const field of FIELDS) {
    for (const member of ordered) {
      const value = member[field]
      if (value !== null && value !== undefined && value !== '' && !(field === 'hasTime' && value === false)) {
        merged[field] = value
        fieldOrigins[field] = recordOrigin(member)
        break
      }
    }
  }

  // `start` and `hasTime` are one fact, not two. Taking a precise time from one
  // member and a date from another would invent a time on the wrong day. A time
  // is borrowed only from a member whose start falls on the SAME day as the
  // winning start: an exhibition's opening-night row (one day, 19:00) used to
  // overwrite the exhibition's own first day with the vernissage's.
  const startDay = merged.start ? dayKey(dayOf(merged.start)) : null
  const timeWinner = ordered.find((m) => m.start && m.hasTime && isDateTime(m.start)
    && (!startDay || dayKey(dayOf(m.start)) === startDay))
  if (timeWinner) {
    merged.start = timeWinner.start
    merged.hasTime = true
    fieldOrigins.start = recordOrigin(timeWinner)
  } else {
    merged.hasTime = false
  }

  // Union, never intersection: a source calling something free and another staying
  // silent is not a contradiction, and losing `recommended` on merge would throw
  // away exactly the signal that matters most.
  merged.signals = uniq(ordered.flatMap((m) => m.signals ?? []))
  if (merged.signals.includes('free')) merged.cost = null

  merged.sources = dedupeSources(ordered.flatMap((m) => m.sources ?? []))
  merged.saved = ordered.some((m) => m.saved)

  // Both underlying rows stay addressable after a merge, because they're written
  // to for different reasons: a dismissal goes to the Radar row, a Wanderlist
  // link points at the Findings row. Losing either would make the merged event
  // read-only in a way the un-merged ones aren't.
  merged.radarId = ordered.find((m) => m.origin === 'radar')?.id ?? null
  merged.findingsId = ordered.find((m) => m.origin === 'wanderlist')?.id ?? null

  // One id for as long as the event is in Radar: keeping it in Wanderlist can make that the more trusted
  // record, and the event then read as gone and another as new.
  merged.id = merged.radarId ?? base.id

  // Wanderlist's own decisions always come from the Findings row — the Radar row
  // has no opinion about whether you're going, and a merge must not invent one.
  const wl = ordered.find((m) => m.origin === 'wanderlist')
  merged.attended = wl?.attended ?? false
  merged.skipped = wl?.skipped ?? false
  merged.going = wl?.going ?? false
  merged.plannedDate = wl?.plannedDate ?? null
  merged.plannedTime = wl?.plannedTime ?? null
  merged.dateExpiring = wl?.dateExpiring ?? null
  merged.hasTickets = wl?.hasTickets ?? false

  // Dismissal lives on the Radar row for the same reason: it's the only one the
  // app writes. `some` rather than the base's value, so a merge can't resurrect
  // something you dismissed.
  merged.dismissed = ordered.some((m) => m.dismissed)
  merged.dismissedAt = ordered.map((m) => m.dismissedAt).filter(Boolean).sort().pop() ?? null
  merged.confidence = ordered.reduce(
    (best, m) => ((CONFIDENCE_RANK[m.confidence] ?? 0) > (CONFIDENCE_RANK[best] ?? 0) ? m.confidence : best),
    'uncertain',
  )
  merged.checked = ordered.map((m) => m.checked).filter(Boolean).sort().pop() ?? null
  merged.mergedFrom = ordered.map((m) => m.id).filter(Boolean)
  merged.fieldOrigins = fieldOrigins
  merged.fieldConflicts = fieldConflicts(ordered, merged)
  return merged
}

/** Where a record came from, as provenance can honestly state it. */
export function recordOrigin(member) {
  return {
    id: member.id ?? null,
    store: member.origin ?? 'radar',
    confidence: member.confidence ?? 'reported',
    checked: member.checked ?? null,
    // The editorial sources behind THIS record — all of them. Your own
    // Wanderlist row is not a source (EventDetail's provenanceSources).
    sources: uniq((member.sources ?? []).filter((s) => s.kind !== 'saved').map((s) => s.name)),
  }
}

/** The value a field takes for disagreement purposes, or null when the member
 *  says nothing about it (silence is never a disagreement). */
const COMPARE = {
  when(m) {
    if (!m.start) return null
    const day = dayKey(dayOf(m.start))
    return { day, time: m.hasTime && isDateTime(m.start) ? formatTime(m.start) : null, end: m.end ? dayKey(dayOf(m.end)) : null }
  },
  venue(m) { return m.venue ? m.venue : null },
  cost(m) {
    if ((m.signals ?? []).includes('free')) return 0
    return typeof m.cost === 'number' ? m.cost : null
  },
  link(m) { return m.link ? m.link : null },
}

const AGREE = {
  // More precision is not disagreement: a time where the other has only the day,
  // or a closing date where the other gave none.
  when: (a, b) => a.day === b.day && (!a.time || !b.time || a.time === b.time) && (!a.end || !b.end || a.end === b.end),
  venue: (a, b) => { const fa = fold(a); const fb = fold(b); return fa === fb || fa.includes(fb) || fb.includes(fa) },
  cost: (a, b) => a === b,
  link: (a, b) => normalizeUrl(a) === normalizeUrl(b),
}

function normalizeUrl(u) {
  return String(u).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase()
}

/** For each comparable field, every member value that disagrees with the
 *  merged one — with the record it came from. Empty object when all agree. */
export function fieldConflicts(ordered, merged) {
  const out = {}
  for (const field of Object.keys(COMPARE)) {
    const chosen = COMPARE[field](merged)
    if (chosen === null) continue
    const others = []
    for (const m of ordered) {
      const v = COMPARE[field](m)
      if (v === null || AGREE[field](chosen, v)) continue
      if (others.some((o) => AGREE[field](o.value, v))) continue
      others.push({ value: v, origin: recordOrigin(m) })
    }
    if (others.length) out[field] = { chosen, others }
  }
  return out
}

export function dedupeSources(sources) {
  const seen = new Map()
  for (const s of sources) {
    // A source is identified by its URL when it has one — the same article linked
    // from two rows is one mention, not two — and by its name otherwise.
    const id = s.url ? s.url.replace(/[?#].*$/, '') : `name:${fold(s.name)}`
    const existing = seen.get(id)
    if (!existing || (s.date && (!existing.date || s.date > existing.date))) seen.set(id, s)
  }
  return [...seen.values()]
}

/** Single-pass clustering over the whole pool. O(n·clusters) rather than O(n²):
 *  each event is compared against the BEST-scoring existing cluster head, not
 *  against every other event. At one city's weekly event volume that's plenty. */
export function dedupe(events) {
  const clusters = []
  for (const event of events) {
    let best = null
    let bestScore = 0
    for (const cluster of clusters) {
      const score = Math.max(...cluster.map((member) => similarity(event, member)))
      if (score > bestScore) { bestScore = score; best = cluster }
    }
    if (best && bestScore >= MATCH_THRESHOLD) best.push(event)
    else clusters.push([event])
  }
  return clusters.map(mergeCluster)
}

/**
 * "You've seen this before": an event not in Wanderlist itself, whose title and
 * venue match a Findings row for ANOTHER date that you marked Attended, gets
 * `seenOn` — that night's day key, the latest if there are several. Same matching
 * as `similarity`, minus the dates: a repeat run is exactly what dedupe keeps
 * apart, and exactly what this is about. Says nothing when the row is not
 * attended (a kept-but-not-gone row for another date is no news about this one).
 * Marquee shows the same thing as "seen <date>" (2026-12-06).
 */
export function markSeen(pool) {
  const seenRows = pool.filter((e) => e.origin === 'wanderlist' && !e.radarId && e.attended && e.start)
  if (!seenRows.length) return pool
  const undated = (e) => ({ ...e, start: null, end: null })
  return pool.map((event) => {
    if (event.saved || !event.radarId) return event
    let seenOn = null
    for (const row of seenRows) {
      if (similarity(undated(event), undated(row)) < MATCH_THRESHOLD) continue
      const day = dayKeyOf(row.start)
      if (day && (!seenOn || day > seenOn)) seenOn = day
    }
    return seenOn ? { ...event, seenOn } : event
  })
}
