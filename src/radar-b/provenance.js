// Field-level provenance for the detail view: which record each shown detail came
// from, and what the other records said when they disagreed. Pure — the data is
// built by dedupe.js's mergeCluster (`fieldOrigins`, `fieldConflicts`); this
// decides what is worth showing and says it in words.

import { dayMonth, parseDay } from './dates.js'

/** The fields a reader acts on, in the detail view's own order, and the
 *  `fieldOrigins` key each one is credited under. */
export const PROVENANCE_FIELDS = [
  { field: 'when', origin: 'start' },
  { field: 'venue', origin: 'venue' },
  { field: 'cost', origin: 'cost' },
  { field: 'summary', origin: 'summary' },
  { field: 'link', origin: 'link' },
]

/** Worth showing only when it can say something the source list can't: the
 *  event was assembled from more than one record, or records disagree. A
 *  single Radar row's details all come from that row — the list says so. */
export function showsFieldProvenance(event) {
  return (event.mergedFrom?.length ?? 0) > 1 || conflictCount(event) > 0
}

export function conflictCount(event) {
  return Object.keys(event.fieldConflicts ?? {}).length
}

export function hasConflict(event, field) {
  return Boolean(event.fieldConflicts?.[field])
}

/** One row per field the event actually has. */
export function fieldProvenance(event) {
  const origins = event.fieldOrigins ?? {}
  const conflicts = event.fieldConflicts ?? {}
  return PROVENANCE_FIELDS
    .filter(({ field, origin }) => origins[origin] || conflicts[field])
    .map(({ field, origin }) => ({ field, origin: origins[origin] ?? null, conflict: conflicts[field] ?? null }))
}

/**
 * A record, said honestly.
 *
 *  - Your Wanderlist entry is yours, not a source.
 *  - A Radar row with ONE source: the detail came from that source.
 *  - A Radar row with several: the row is the skill's synthesis of all of them,
 *    and nothing records which one supplied this detail — so it is "compiled
 *    from" them, never credited to one. Naming the first would let an editorial
 *    roundup appear to confirm something it only repeated, or never printed.
 *  - Confidence is the row's: `confirmed` means read off the event's own page.
 */
export function originLabel(origin, t) {
  if (!origin) return t('prov.unknown')
  if (origin.store === 'wanderlist') return t('prov.wanderlist')
  const bits = [t(`prov.confidence.${origin.confidence}`)]
  const names = origin.sources ?? []
  if (names.length === 1) bits.push(names[0])
  else if (names.length > 1) bits.push(t('prov.compiledFrom', { names: names.join(', ') }))
  return bits.join(' · ')
}

/** A conflicting value, in the same words the rest of the screen uses. */
export function valueLabel(field, value, t) {
  const lang = t('__lang__')
  if (field === 'when') {
    const day = dayMonth(parseDay(value.day), lang)
    const end = value.end && value.end !== value.day ? ` – ${dayMonth(parseDay(value.end), lang)}` : ''
    return `${day}${end}${value.time ? `, ${value.time}` : ''}`
  }
  if (field === 'cost') return value === 0 ? t('detail.free') : t('card.lei', { n: value })
  if (field === 'link') {
    try { return new URL(value).hostname.replace(/^www\./, '') } catch { return String(value) }
  }
  return String(value)
}
