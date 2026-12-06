/**
 * Provocations — "the app's only voice" (SILVA.md). Places things beside
 * each other and says nothing: never summarizes, never explains the
 * connection, never writes the insight. Computed fresh each session from
 * data that already exists — there's no Notion database for a
 * provocation itself.
 *
 * Six kinds need no key and no network: four deterministic, two
 * mycorrhizal (embeddings-only, never triggering the model to load — see
 * lib/vectorCache.ts and App.tsx, which only ever *peek* an already-cached
 * vector here). The seventh, Tension, is "embeddings + model" per
 * SILVA.md: `gatherTension` below only narrows candidates to a similarity
 * band (topically related, not near-identical) — confirming an actual
 * contradiction is a live Anthropic call, made once, only on whichever
 * single candidate this module ends up picking, by lib/tension.ts's
 * `confirmTension` (called by the caller, never from inside this module,
 * which stays fully synchronous and key-agnostic). Tension is only ever
 * eligible when the caller passes `tensionEnabled: true` — i.e. only once
 * a real Anthropic key exists (App.tsx gates this on Settings).
 */

import type { Thing } from './notion'
import type { Locus } from './loci'
import type { Path } from './paths'
import { cosineSimilarity } from './embeddings'
import { daysSinceSeen, type SeenMap } from './seen'

export type ProvocationKind =
  | 'shuffle'
  | 'random-clearing'
  | 'long-unvisited'
  | 'blind-pairing'
  | 'near-neighbours'
  | 'clearing-forming'
  | 'tension'

export type Provocation =
  | { kind: 'shuffle'; thing: Thing }
  | { kind: 'random-clearing'; locus: Locus; things: Thing[] }
  | { kind: 'long-unvisited'; thing: Thing }
  | { kind: 'blind-pairing'; a: Thing; b: Thing }
  | { kind: 'near-neighbours'; a: Thing; b: Thing; similarity: number }
  | { kind: 'clearing-forming'; things: Thing[] }
  | { kind: 'tension'; a: Thing; b: Thing }

/** The things a provocation puts on screen, so Today does not show the same
 *  one again a section further down. */
export function provocationThingIds(p: Provocation | null): string[] {
  if (!p) return []
  switch (p.kind) {
    case 'shuffle':
    case 'long-unvisited':
      return [p.thing.id]
    case 'random-clearing':
    case 'clearing-forming':
      return p.things.map((t) => t.id)
    default:
      return [p.a.id, p.b.id]
  }
}

// Genuinely not looked at in this long. Silva now *does* track viewing history
// (lib/seen.ts), so this is the real thing rather than the approximation it
// used to be: this filtered on `daysSince(thing.kept)`, which could not tell a
// thing you reread weekly from one you had never opened — and whose candidate
// pool only ever grew, since nothing you did drained it.
export const LONG_UNVISITED_DAYS = 180
// Higher bar than Search's 0.35 — a provocation should be a confident
// nudge, not the same net a search box casts.
export const NEAR_NEIGHBOUR_THRESHOLD = 0.55
export const CLEARING_FORMING_THRESHOLD = 0.5
export const CLEARING_FORMING_MIN_SIZE = 4
// A candidate band below the near-neighbours bar: topically related enough
// that a contradiction would mean something, not so similar they're just
// agreeing (that's near-neighbours' territory). This alone is only a
// candidate pool — see this module's header comment.
export const TENSION_MIN_SIMILARITY = 0.3
export const TENSION_MAX_SIMILARITY = NEAR_NEIGHBOUR_THRESHOLD

function keptThings(things: Thing[]): Thing[] {
  return things.filter((t) => t.state === 'Kept')
}

function pairKey(aId: string, bId: string): string {
  return [aId, bId].sort().join('::')
}

/** A pair already connected by a real Path isn't a discovery — it's
 *  already asserted. Both pairwise kinds exclude these. */
function isConnected(aId: string, bId: string, paths: Path[]): boolean {
  const key = pairKey(aId, bId)
  return paths.some((p) => p.fromId && p.toId && pairKey(p.fromId, p.toId) === key)
}

/** Stable identity for a provocation, used both to exclude something
 *  already dismissed and to record a new dismissal. */
export function provocationKey(p: Provocation): string {
  switch (p.kind) {
    case 'shuffle':
      return `shuffle:${p.thing.id}`
    case 'random-clearing':
      return `random-clearing:${p.locus.id}`
    case 'long-unvisited':
      return `long-unvisited:${p.thing.id}`
    case 'blind-pairing':
      return `blind-pairing:${pairKey(p.a.id, p.b.id)}`
    case 'near-neighbours':
      return `near-neighbours:${pairKey(p.a.id, p.b.id)}`
    case 'clearing-forming':
      return `clearing-forming:${p.things.map((t) => t.id).sort().join(',')}`
    case 'tension':
      return `tension:${pairKey(p.a.id, p.b.id)}`
  }
}

/**
 * Every pairwise kind below is O(n²) by nature, and SILVA.md sizes the
 * collection at "5 000 things" — where that is 12.5 million pairs, enough to
 * hang the tab building the candidate array before a single cosine is
 * computed. So the pairwise kinds consider only the most recently kept slice.
 *
 * This is a real limit, stated rather than hidden: a provocation is a nudge
 * drawn from what is live in the collection, not a proof that no better pair
 * exists anywhere in it. The single-thing kinds (Shuffle, Long unvisited, A
 * random clearing) are O(n) and still see everything.
 */
export const MAX_PAIRWISE_THINGS = 300

/** The most recently kept `limit` things — the slice the pairwise kinds work
 *  over. Sorted by `kept` descending; something with no date sorts last
 *  rather than being dropped. */
function recentKept(things: Thing[], limit = MAX_PAIRWISE_THINGS): Thing[] {
  const kept = keptThings(things)
  if (kept.length <= limit) return kept
  return [...kept].sort((a, b) => (b.kept || '').localeCompare(a.kept || '')).slice(0, limit)
}

function gatherShuffle(things: Thing[]): Provocation[] {
  return keptThings(things).map((thing) => ({ kind: 'shuffle', thing }))
}

function gatherRandomClearing(loci: Locus[], things: Thing[]): Provocation[] {
  return loci
    .map((locus) => ({ kind: 'random-clearing' as const, locus, things: things.filter((t) => t.lociIds.includes(locus.id)) }))
    .filter((p) => p.things.length > 0)
}

function gatherLongUnvisited(things: Thing[], seen: SeenMap, today: Date): Provocation[] {
  return keptThings(things)
    .filter((t) => daysSinceSeen(t, seen, today) >= LONG_UNVISITED_DAYS)
    .map((thing) => ({ kind: 'long-unvisited', thing }))
}

function gatherBlindPairing(things: Thing[], paths: Path[]): Provocation[] {
  const kept = recentKept(things)
  const out: Provocation[] = []
  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      if (isConnected(kept[i].id, kept[j].id, paths)) continue
      out.push({ kind: 'blind-pairing', a: kept[i], b: kept[j] })
    }
  }
  return out
}

function gatherNearNeighbours(things: Thing[], paths: Path[], vectorsById: Map<string, Float32Array>): Provocation[] {
  const kept = recentKept(things).filter((t) => vectorsById.has(t.id))
  const out: Provocation[] = []
  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      if (isConnected(kept[i].id, kept[j].id, paths)) continue
      const similarity = cosineSimilarity(vectorsById.get(kept[i].id)!, vectorsById.get(kept[j].id)!)
      if (similarity < NEAR_NEIGHBOUR_THRESHOLD) continue
      out.push({ kind: 'near-neighbours', a: kept[i], b: kept[j], similarity })
    }
  }
  return out
}

/** A simple greedy cluster, not real k-means — good enough for a
 *  provocation, which is a nudge, not an authoritative grouping. */
function gatherClearingForming(things: Thing[], vectorsById: Map<string, Float32Array>): Provocation[] {
  const kept = recentKept(things).filter((t) => vectorsById.has(t.id))
  const out: Provocation[] = []
  for (const seed of kept) {
    const seedVector = vectorsById.get(seed.id)!
    const neighbours = kept.filter((t) => {
      if (t.id === seed.id) return false
      return cosineSimilarity(seedVector, vectorsById.get(t.id)!) >= CLEARING_FORMING_THRESHOLD
    })
    const group = [seed, ...neighbours]
    if (group.length < CLEARING_FORMING_MIN_SIZE) continue
    // Skip a group that's already entirely gathered under one locus —
    // nothing new to notice there.
    const alreadyGathered = seed.lociIds.some((locusId) => group.every((t) => t.lociIds.includes(locusId)))
    if (alreadyGathered) continue
    out.push({ kind: 'clearing-forming', things: group })
  }
  return out
}

function gatherTension(things: Thing[], paths: Path[], vectorsById: Map<string, Float32Array>): Provocation[] {
  const kept = recentKept(things).filter((t) => vectorsById.has(t.id))
  const out: Provocation[] = []
  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      if (isConnected(kept[i].id, kept[j].id, paths)) continue
      const similarity = cosineSimilarity(vectorsById.get(kept[i].id)!, vectorsById.get(kept[j].id)!)
      if (similarity < TENSION_MIN_SIMILARITY || similarity >= TENSION_MAX_SIMILARITY) continue
      out.push({ kind: 'tension', a: kept[i], b: kept[j] })
    }
  }
  return out
}

export interface PickProvocationInput {
  things: Thing[]
  loci: Locus[]
  paths: Path[]
  vectorsById: Map<string, Float32Array>
  dismissed: Set<string>
  /** Last-seen history (lib/seen.ts). Defaults to empty, which falls every
   *  thing back to its `kept` date — the old, cruder behaviour. */
  seen?: SeenMap
  today?: Date
  random?: () => number
  /** Only eligible once a real Anthropic key exists — see this module's
   *  header comment. Defaults to false so every existing caller/test
   *  keeps working unchanged. */
  tensionEnabled?: boolean
}

/**
 * Uniform random among *eligible kinds* first, then uniform within that
 * kind's candidates — picking uniformly over every individual candidate
 * would let whichever kind happens to have the most instances (often
 * Shuffle or Blind pairing) dominate every session.
 */
export function pickProvocation({
  things,
  loci,
  paths,
  vectorsById,
  dismissed,
  seen = {},
  today = new Date(),
  random = Math.random,
  tensionEnabled = false,
}: PickProvocationInput): Provocation | null {
  const byKind = [
    gatherShuffle(things),
    gatherRandomClearing(loci, things),
    gatherLongUnvisited(things, seen, today),
    gatherBlindPairing(things, paths),
    gatherNearNeighbours(things, paths, vectorsById),
    gatherClearingForming(things, vectorsById),
    ...(tensionEnabled ? [gatherTension(things, paths, vectorsById)] : []),
  ].map((candidates) => candidates.filter((p) => !dismissed.has(provocationKey(p))))
    .filter((candidates) => candidates.length > 0)

  if (byKind.length === 0) return null

  const chosenKind = byKind[Math.floor(random() * byKind.length)]
  return chosenKind[Math.floor(random() * chosenKind.length)]
}
