// One night, watched twice (§9.107).
//
// A company's page (mystage's organisers) lists nights at theatres that may be
// watched in their own right: De Profundis is on both Teatrul Stela Popescu's page
// and the museum's. The theatre's own row keeps the night and the company's copy goes.

import { slug } from './shared.js'

/** The mystage place a watched row reads, as its programme or as its Adapter Config. */
function placeIds(venue) {
  return [venue?.url, venue?.config]
    .map((url) => /mystage\.ro\/locatii\/[^/?#]*-(\d+)/.exec(String(url ?? ''))?.[1])
    .filter(Boolean)
}

const night = (e) => `${e.date}T${e.time ?? ''}:${slug(e.title)}`

/**
 * `results` with every night dropped that another watched row covers.
 *
 * A row that did not answer in full still covers its place: the app carries what
 * it last showed, and letting the company's copy in for one bad evening would
 * report that night as new, then as cancelled the day after. A row that answered
 * and does not list the night does not cover it. Call after `judge`.
 */
export function dropCovered(results, venues) {
  const covers = new Map()
  for (const venue of venues ?? []) {
    const result = results.find((r) => (venue.id ? r.venueId === venue.id : r.venue === venue.name))
    const answered = (result?.status === 'ok' || result?.status === 'empty') && !result.health?.partial
    for (const id of placeIds(venue)) covers.set(id, answered ? new Set(result.events.map(night)) : 'unknown')
  }
  for (const result of results) {
    if (!result.events?.some((e) => e.place)) continue
    result.events = result.events.filter((e) => {
      const cover = e.place ? covers.get(e.place.id) : null
      return !cover || (cover !== 'unknown' && !cover.has(night(e)))
    })
  }
  return results
}
