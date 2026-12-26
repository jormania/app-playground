// The Findings schema — the ONE definition of Wanderlist's Notion database,
// shared by the two apps that write to it.
//
// Promoted out of src/wanderlist/notion.js when Radar-B became the second writer.
// Wanderlist re-exports every symbol below from its own notion.js, so its import
// paths and its existing notion.test.js coverage are unchanged — that test suite
// is the proof this move was behaviour-preserving.
//
// Why share rather than copy: Radar-B's whole "discover → save" handoff writes a
// Findings row, and a second, independently-maintained copy of these property
// names is a schema drift waiting to happen. One of the two apps would eventually
// write `Tags: ["Free"]` where the other writes `["free"]` and the filter chips
// would quietly fork. The schema lives here now; both apps read it from one place.
//
// Property names and types are documented in WANDERLIST.md and in the `wanderlist`
// skill. Change them in all three, or in none.

/** Gabriel's live Findings database — the built-in default for both apps. */
export const FINDINGS_DATABASE_ID = '41c42bc4dfb543f49051810b3c5880fe'

/** The closed `Category` vocabulary. Single-select; only propose a new value
 *  deliberately (see the wanderlist skill's intake rules). */
export const FINDINGS_CATEGORIES = ['event', 'discovery', 'venue', 'idea', 'culture', 'movie', 'art', 'play', 'concert']

/** The established `Tags` vocabulary. New tags should be rare. */
export const FINDINGS_TAGS = ['free', 'ticketed', 'outdoor', 'indoor', 'with-friends', 'solo', 'music', 'walk', 'food', 'nightlife', 'history', 'expo', 'beach']

/** Notion caps a single rich_text object's `content` at 2000 characters, so any
 *  long text we WRITE (Description) is split into <=2000-char chunks; reading is
 *  the reverse (concatenate). */
export const RICH_TEXT_LIMIT = 2000

/** Join an array of Notion rich_text objects back into one plain string. */
export function richTextToPlain(richText) {
  if (!Array.isArray(richText)) return ''
  return richText.map(rt => (rt && rt.plain_text != null ? rt.plain_text : (rt?.text?.content ?? ''))).join('')
}

/** Split a plain string into Notion rich_text objects, none exceeding the limit.
 *  Empty string -> [] (Notion clears the property). */
export function plainToRichText(text, limit = RICH_TEXT_LIMIT) {
  const str = text == null ? '' : String(text)
  if (str.length === 0) return []
  const chunks = []
  for (let i = 0; i < str.length; i += limit) {
    chunks.push({ text: { content: str.slice(i, i + limit) } })
  }
  return chunks
}

/** Casing convention for the two select-y fields, enforced on both read and write
 *  so a mixed-case value (from before this rule, or typed straight into Notion)
 *  still displays and re-saves normalized — and so Tags/Category never fork
 *  "Free" from "free" into two separate filter keys. */
export function normalizeTag(name) {
  return String(name || '').trim().toLowerCase()
}
export const normalizeCategory = normalizeTag

/** This browser's current UTC offset as "+03:00" / "-05:00" — appended to a
 *  Planned Date + time when writing it to Notion, so the stored instant matches
 *  the wall-clock time actually picked. getTimezoneOffset() returns minutes WEST
 *  of UTC (positive west); the conventional ISO sign is east-positive, hence the
 *  negation. */
export function localOffsetString(date = new Date()) {
  const totalMin = -date.getTimezoneOffset()
  const sign = totalMin >= 0 ? '+' : '-'
  const abs = Math.abs(totalMin)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  return `${sign}${hh}:${mm}`
}

/** Combine a day key + optional 'HH:MM' into what Notion's date property expects:
 *  a bare day key with no time, or a full ISO datetime with this browser's offset. */
export function combinePlannedStart(date, time) {
  if (!date) return null
  if (!time) return date
  // The offset of THAT day, not today's: a July plan made in winter was stored an hour late.
  return `${date}T${time}:00${localOffsetString(new Date(`${date}T${time}:00`))}`
}

/** Split a Notion date property's `start` back into a day key + optional 'HH:MM', on this device's clock.
 *
 *  Written with one of this device's own offsets, the hour is what it says, even the summer offset on a winter
 *  day, which is how rows were stored until 2026-12-23. With any other (Claude may write UTC), it is converted. */
export function splitPlannedStart(start) {
  if (!start) return { date: null, time: null }
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(start)
  if (!m) return { date: null, time: null }
  const zone = m[2] ? /(?:Z|[+-]\d{2}:\d{2})$/.exec(start)?.[0].replace('Z', '+00:00') : null
  const year = Number(m[1].slice(0, 4))
  const at = new Date(start)
  if (!zone || Number.isNaN(at.getTime()) || [0, 6].some((month) => localOffsetString(new Date(year, month, 1)) === zone)) return { date: m[1], time: m[2] || null }
  const two = (n) => String(n).padStart(2, '0')
  return { date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, time: `${two(at.getHours())}:${two(at.getMinutes())}` }
}

/** Over and done with, either way: you went, or you decided not to. */
export const isClosed = (e) => Boolean(e?.attended || e?.skipped)

/**
 * Build the `properties` payload for a Findings create/update call.
 *
 * Never writes formula or read-only props. A null clears the property in Notion;
 * empty string / empty array do too, for their respective types.
 *
 * The entry shape is Wanderlist's app model:
 *   { name, description, link, category, place, placeUrl, tags[], attended, going,
 *     cost, skipped?, paid?, dateAdded, dateExpiring, plannedDate, plannedTime }
 * `skipped` and `paid` are written only when the entry has them: a new row has neither, and a copy of the
 * database made before those columns existed would refuse the whole write.
 * Photo and Tickets are deliberately absent — they're file properties, written out
 * of band through the upload endpoints rather than through this payload. A new row can start
 * with a picture by its address: `pictureProps`.
 */
export function toFindingsProps(entry) {
  const e = entry || {}
  return {
    Name: { title: plainToRichText(e.name) },
    Description: { rich_text: plainToRichText(e.description) },
    Link: { url: e.link ? String(e.link) : null },
    Category: { select: e.category ? { name: normalizeCategory(e.category) } : null },
    Place: { rich_text: plainToRichText(e.place) },
    Map: { url: e.placeUrl ? String(e.placeUrl) : null },
    Tags: { multi_select: [...new Set((e.tags ?? []).map(normalizeTag).filter(Boolean))].map(name => ({ name })) },
    Attended: { checkbox: Boolean(e.attended) },
    Going: { checkbox: Boolean(e.going) },
    // Cost is an optional number (Romanian lei). A blank/absent cost clears the
    // property; never write NaN (a non-numeric string slipping through) — treat
    // that as "no cost".
    Cost: { number: e.cost === '' || e.cost == null || Number.isNaN(Number(e.cost)) ? null : Number(e.cost) },
    ...(e.skipped === undefined ? {} : { Skipped: { checkbox: Boolean(e.skipped) } }),
    ...(e.paid === undefined ? {} : { Paid: { number: e.paid === '' || e.paid == null || Number.isNaN(Number(e.paid)) ? null : Number(e.paid) } }),
    'Date Added': { date: e.dateAdded ? { start: e.dateAdded } : null },
    'Date Expiring': { date: e.dateExpiring ? { start: e.dateExpiring } : null },
    'Planned Date': { date: e.plannedDate ? { start: combinePlannedStart(e.plannedDate, e.plannedTime) } : null },
  }
}

/** The Photo of a new row, by its web address: the event's own picture, kept with it so that it doesn't
 *  depend on what Radar-B or Marquee still has on this device. Nothing for anything Notion would refuse. */
export function pictureProps(url) {
  const at = String(url ?? '').trim()
  return /^https:\/\/\S+$/i.test(at) && at.length <= 2000 ? { Photo: { files: [{ type: 'external', name: 'Picture', external: { url: at } }] } } : {}
}

/** Adds the row. If Notion won't have the picture, the row goes in without it: that is no reason to lose it. */
export async function addFinding(call, page) {
  try { return await call('pages', 'POST', page) } catch (err) {
    if (!page.properties.Photo || !/\bphoto\b|\bexternal\b/i.test(err?.message ?? '')) throw err
    const { Photo: _, ...properties } = page.properties
    return call('pages', 'POST', { ...page, properties })
  }
}

// ── The source line ──────────────────────────────────────────────────────────
// Findings has no Sources property: an app that adds a row says where it came from
// in one last paragraph of the Description —
//   "📡 Via Radar-B — menționat de Radio București FM."
//   "📡 Via Marquee — listed by Club Control."
// Written here by every app that adds rows (Radar-B, Marquee), read back here by
// every app that shows them (Wanderlist's item view, Radar-B's detail), so the
// format can't drift between writer and reader. A convention inside a text field,
// not a schema change: Notion and the `wanderlist` skill see plain text.

export const SOURCE_MARK = '📡'
const SOURCE_LINE_RE = /(?:^|\n)[ \t]*📡[ \t]*Via[ \t]+([^—\n]+?)[ \t]*—[ \t]*([^\n]+?)[ \t]*\.?[ \t]*$/u

/** Append the source line to a description. `detail` without a final full stop. */
export function withSourceLine(description, via, detail) {
  const body = description == null ? '' : String(description).replace(/\s+$/, '')
  if (!via || !detail) return body
  const line = `${SOURCE_MARK} Via ${via} — ${detail}.`
  return body ? `${body}\n\n${line}` : line
}

/** Split a description into its body and its source line ({ via, detail } or null).
 *  Only a LAST paragraph counts: the same words mid-text are someone's note. */
export function splitSourceLine(description) {
  const text = typeof description === 'string' ? description.replace(/\s+$/, '') : ''
  const m = SOURCE_LINE_RE.exec(text)
  if (!m) return { body: text, source: null }
  return { body: text.slice(0, m.index).replace(/\s+$/, ''), source: { via: m[1].trim(), detail: m[2].trim() } }
}

// `Place` is one string holding venue, street and city. For display it splits at the
// first comma into a venue name and an address — unless the first part is itself a
// street or a number, in which case it is all address.
const STREETISH = /^(str(ada)?|bd|b-?dul|bulevardul|calea|șos(eaua)?|sos(eaua)?|piața|splaiul|aleea|intrarea)\b\.?/iu

/** "Club Control, Strada Constantin Mille 4, sector 1, București" →
 *  { name: 'Club Control', address: 'Strada Constantin Mille 4, sector 1, București' }. */
export function splitPlace(place) {
  const text = typeof place === 'string' ? place.trim() : ''
  if (!text) return null
  const i = text.indexOf(',')
  if (i < 0) return { name: text, address: '' }
  const first = text.slice(0, i).trim()
  if (STREETISH.test(first) || /^\d/.test(first)) return { name: '', address: text }
  return { name: first, address: text.slice(i + 1).trim() }
}
