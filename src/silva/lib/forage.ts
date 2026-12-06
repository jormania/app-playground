import type { Thing } from './notion'
import { cosineSimilarity } from './embeddings'
import type { SearchResult } from './search'

/**
 * Forage's own shapes, apart from the matching itself (lib/search.ts).
 *
 * The Forest shows what is there; Forage shows what is *near*. So its
 * results are split by how they were found, words first and meaning
 * second, and any result can become the next question ("More like this"),
 * which is how a half-memory turns into a thread you follow.
 */

/** Closer than this to the thing you are following from. Below the search
 *  box's own threshold would be noise; this is the same bar. */
export const NEAR_THRESHOLD = 0.35
export const NEAR_LIMIT = 20

/** Everything near `origin` in meaning, closest first, `origin` itself left
 *  out. Empty when `origin` has no vector yet. */
export function nearTo(
  origin: Thing,
  candidates: Thing[],
  vectorsById: Map<string, Float32Array>,
  { limit = NEAR_LIMIT, threshold = NEAR_THRESHOLD }: { limit?: number; threshold?: number } = {},
): SearchResult[] {
  const self = vectorsById.get(origin.id)
  if (!self) return []
  const out: SearchResult[] = []
  for (const thing of candidates) {
    if (thing.id === origin.id) continue
    const vector = vectorsById.get(thing.id)
    if (!vector) continue
    const score = cosineSimilarity(self, vector)
    if (score >= threshold) out.push({ thing, matchType: 'semantic', score })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Results with your words in them, and the ones found by meaning alone —
 *  the second list is what only Forage can show. Order inside each is kept. */
export function splitByWords(results: SearchResult[]): { withWords: SearchResult[]; byMeaning: SearchResult[] } {
  return {
    withWords: results.filter((r) => r.matchType !== 'semantic'),
    byMeaning: results.filter((r) => r.matchType === 'semantic'),
  }
}

/** How near, in words a person uses. Similarity is not a grade of worth,
 *  only of distance, so three plain steps and no number. */
export function nearness(score: number): string {
  if (score >= 0.6) return 'Very close'
  if (score >= 0.45) return 'Close'
  return 'Further off'
}

/**
 * A few kept things to start from when you remember nothing in particular:
 * the same ones all day, others tomorrow (seeded by the date, as the walk
 * is), and only things Forage can follow from, i.e. with a vector.
 */
export function startingPoints(
  kept: Thing[],
  vectorsById: Map<string, Float32Array>,
  dateKey: string,
  count = 3,
): Thing[] {
  return kept
    .filter((t) => t.state === 'Kept' && vectorsById.has(t.id))
    .map((thing) => ({ thing, order: hash(`${thing.id}:${dateKey}`) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map((x) => x.thing)
}

function hash(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) {
    h = (h << 5) - h + text.charCodeAt(i)
    h |= 0
  }
  return h >>> 0
}
