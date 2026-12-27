// The galleries whose events always lead (Gabriel, 2026-12-27). The skill has the same two under
// "Always first" in SKILL.md: change both or neither.

import { fold } from './dedupe.js'

/** Matched on the folded venue and organizer, as whole words: "H’art" folds to "hart" or "h art"
 *  depending on its apostrophe, and must not be found inside "Hearth". Never on the title: a talk named
 *  after a gallery is not one of its events. */
export const FAVOURITES = [
  { name: 'H’art', match: /\bh ?art\b/ },
  { name: 'Galeria Posibilă', match: /\b(galeria posibila|posibila gallery)\b/ },
]

export function isFavourite(event) {
  return [event.venue, event.organizer].some((who) => {
    const text = fold(who)
    return FAVOURITES.some((f) => f.match.test(text))
  })
}
