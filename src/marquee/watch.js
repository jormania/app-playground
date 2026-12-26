// The shows you asked to hear about if they come back, as they are kept in Notion: one text column,
// Watching, on the venue's own row, a readable line per show:
//
//   De Profundis │ missed 2026-12-27 │ since 2026-12-23
//
// `key …` follows where a show's identity isn't its title (programme.js's productionId). The evening
// check reads the same lines (api/_lib/marquee/serverVenues.js), so change the format in both or neither.
// The browser keeps a copy (store.js): it is what the screen draws, and it holds anything not sent yet.

export const clean = (s) => String(s ?? '').replace(/[│\s]+/g, ' ').trim()
export const idOf = (venue, key) => `${venue}::${key}`.toLowerCase()

/** The column's text for one venue's watches, `[[id, entry]]`. */
export function watchLines(venue, watches) {
  return watches.map(([id, w]) => {
    const title = clean(w.title)
    const key = id === idOf(venue, title) ? null : id.slice(venue.length + 2)
    return [title, w.missedDate && `missed ${w.missedDate}`, w.watchedAt && `since ${w.watchedAt.slice(0, 10)}`, key && `key ${key}`].filter(Boolean).join(' │ ')
  }).join('\n')
}

/** `{ [id]: entry }` from a venue's column. A line typed by hand, with only a title, is a watch too. */
export function parseWatches(venue, text) {
  const out = {}
  for (const line of String(text ?? '').split('\n')) {
    const [title, ...rest] = line.split('│').map((x) => x.trim())
    if (!title) continue
    const field = (name) => rest.find((x) => x.startsWith(`${name} `))?.slice(name.length + 1).trim() || null
    out[idOf(venue, field('key') ?? title)] = { title, venue, watchedAt: field('since'), missedDate: field('missed'), synced: true }
  }
  return out
}

/**
 * This browser's watches and Notion's, made one. Notion decides about anything it has been told of: a
 * watch called off on another device goes here too. One it was never told of stays, and is sent (`push`).
 * With no Watching column in the database, everything stays as it was, on this device only.
 */
export function mergeWatches(local, venues) {
  const kept = (venues ?? []).filter((v) => v.watching != null)
  if (!kept.length) return { list: local, push: [] }
  const list = Object.assign({}, ...kept.map((v) => parseWatches(v.name, v.watching)))
  const push = []
  for (const [id, w] of Object.entries(local)) {
    if (list[id] || w.synced) continue
    list[id] = w
    if (kept.some((v) => v.name === w.venue)) push.push(id)
  }
  return { list, push }
}
