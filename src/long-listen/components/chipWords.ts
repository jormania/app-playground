/**
 * Chips that add words to a request typed (or spoken) beside them: the sitting's "Start from",
 * More of this theme's and A different direction's. The request is one line of comma-separated
 * parts; a chip's words are one part, the listener's own words the others.
 */

/** The request's parts, as commas divide them: the listener's own words and the chips' words alike. */
export const partsOf = (request: string): string[] => request.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean)

/**
 * The request with these chips' words chosen: the listener's own words stay where they are, a chip
 * let go takes its words away, a chip chosen adds its words at the end, after a comma.
 */
export function withChips(request: string, all: string[], chosen: string[]): string {
  const parts = partsOf(request).filter((p) => !all.includes(p) || chosen.includes(p))
  return [...parts, ...chosen.filter((w) => !parts.includes(w))].join(', ')
}

/** Which of these chips' words the request holds now. */
export const chipsIn = (request: string, all: string[]): string[] => partsOf(request).filter((p) => all.includes(p))
