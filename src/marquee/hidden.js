// The shows you hid, as they are kept in Notion: one text column, Hidden, on the venue's own row, a title
// per line, so what is hidden on the phone is hidden on the laptop. `key …` follows where a show's identity
// isn't its title, as in the Watching column (watch.js). The browser's copy (store.js) is what the screen
// draws. `told` is what Notion has been told of: a show missing there that it knew of was brought back on
// another device; one it never knew of is still to be sent.
import { clean, idOf } from './watch.js'
import { TRIAGE } from './programme.js'

/** The venue's row a show belongs to, if the database has the column. */
export const rowFor = (venues, id) => (venues ?? []).find((v) => v.hidden != null && id.startsWith(idOf(v.name, ''))) ?? null

/** `{ [id]: title }` from a venue's column. A line typed by hand, with only a title, counts too. */
export function parseHidden(venue, text) {
  const out = {}
  for (const line of String(text ?? '').split('\n')) {
    const [title, ...rest] = line.split('│').map((x) => x.trim())
    if (title) out[idOf(venue, rest.find((x) => x.startsWith('key '))?.slice(4).trim() || title)] = title
  }
  return out
}

/** The column's text. Without a title (hidden before it was kept in Notion), the end of the id will do. */
export function hiddenLines(venue, shows) {
  return Object.entries(shows).map(([id, title]) => {
    const key = id.slice(idOf(venue, '').length)
    const name = clean(title) || key
    return idOf(venue, name) === id ? name : `${name} │ key ${key}`
  }).join('\n')
}

/** This browser's hidden shows and Notion's, made one: `{ triage, told, push }`, `push` being the ids to send.
 *  `since` holds what was pressed here while Notion was being read: about those its answer is already old. */
export function mergeHidden(local, told, venues, since = new Set()) {
  const rows = (venues ?? []).filter((v) => v.hidden != null)
  if (!rows.length) return { triage: local, told, push: [] }
  const theirs = Object.assign({}, ...rows.map((v) => parseHidden(v.name, v.hidden)))
  const triage = Object.fromEntries(Object.keys(theirs).map((id) => [id, TRIAGE.IGNORED]))
  for (const id of since) { if (local[id]) triage[id] = local[id]; else delete triage[id] }
  const push = []
  for (const id of Object.keys(local)) {
    if (triage[id]) continue
    const row = rowFor(rows, id)
    if (row && told.includes(id)) continue
    triage[id] = local[id]
    if (row) push.push(id)
  }
  const known = (id) => (since.has(id) ? told.includes(id) : id in theirs)
  return { triage, told: [...new Set([...Object.keys(theirs), ...told])].filter(known), push }
}
