/** Findings' categories in the one order they are offered in. What is stored never changes; the
 *  words shown are in words.js. */
export const KINDS = ['play', 'movie', 'concert', 'art', 'culture', 'event', 'venue', 'discovery', 'idea']
export const isKind = (v) => KINDS.includes(v)

/** `[{ kind, count }]` for what is there, in that order. */
export function kindsIn(items, kindOf) {
  const n = new Map()
  for (const item of items ?? []) { const k = kindOf(item); if (isKind(k)) n.set(k, (n.get(k) ?? 0) + 1) }
  return KINDS.filter((k) => n.has(k)).map((kind) => ({ kind, count: n.get(kind) }))
}
