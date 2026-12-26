// Notion ⇄ Radar-B model mapping, for both databases Radar-B reads.
//
// Radar-B is overwhelmingly a READER of Notion. It writes exactly two things:
//   1. A new Findings row, when you save an event (see wanderlist.js).
//   2. `Dismissed` / `Dismissed At` on a Radar row — and NOTHING else on it.
//
// (2) is a deliberate, narrow exception to the old "Radar-B never writes Radar"
// rule. Dismissal is *user state*, not event content: it has to survive a phone
// being closed and reappear on the laptop, which localStorage can't do. Those two
// columns are the app's alone — the skill never writes them, and the app never
// touches a content column. Two writers to one table is only dangerous when they
// write the same columns.

import { normalizeEvent } from './model.js'
import { splitSourceLine } from '../shared/findings.js'
import { formatTime, bucharestDayKey, bucharestIso } from './dates.js'

export const NOTION_VERSION = '2022-06-28'

// Property readers. Each one tolerates a property that is missing, of another
// type (a column changed from select to text by hand), or malformed, and answers
// "no value" rather than throwing: one odd row must never take the whole list
// down with it. A `multi_select` option without a name used to throw inside
// `.map`, and with it every row in the query.
const isStr = (v) => typeof v === 'string'

function plain(prop) {
  if (!prop) return null
  const parts = Array.isArray(prop.rich_text) ? prop.rich_text : Array.isArray(prop.title) ? prop.title : []
  const text = parts.map((p) => (isStr(p?.plain_text) ? p.plain_text : '')).join('').trim()
  return text || null
}

function select(prop) {
  const name = prop?.select?.name
  return isStr(name) && name.trim() ? name.trim().toLowerCase() : null
}

function multi(prop) {
  const list = Array.isArray(prop?.multi_select) ? prop.multi_select : []
  return list.map((o) => o?.name).filter((n) => isStr(n) && n.trim()).map((n) => n.trim().toLowerCase())
}

function url(prop) {
  return isStr(prop?.url) ? prop.url.trim() || null : null
}

function number(prop) {
  return typeof prop?.number === 'number' && Number.isFinite(prop.number) ? prop.number : null
}

function checkbox(prop) {
  return prop?.checkbox === true
}

function dateStart(prop) {
  const v = prop?.date?.start
  return isStr(v) && /^\d{4}-\d{2}-\d{2}/.test(v) ? v : null
}

function dateEnd(prop) {
  const v = prop?.date?.end
  return isStr(v) && /^\d{4}-\d{2}-\d{2}/.test(v) ? v : null
}

function hasFiles(prop) {
  return Array.isArray(prop?.files) && prop.files.length > 0
}

/** Split a Notion date `start` into a bare day key + optional 'HH:MM'.
 *
 *  The time is read as a LOCAL wall clock, not sliced out of the string. Notion
 *  preserves whatever offset a value was written with, so the same 19:00 concert
 *  can come back as `…T19:00:00.000+03:00` or as `…T16:00:00.000Z` depending on
 *  who wrote the row — and slicing characters 11–16 turns the second one into a
 *  16:00 concert. `formatTime` is what the WHEN row already uses for the event's
 *  own start, so going through it also makes the two times on screen agree by
 *  construction instead of by both happening to be +03:00. */
export function splitStart(start) {
  if (!start) return { date: null, time: null }
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(start))
  if (!m) return { date: null, time: null }
  if (!hasTimeOf(start)) return { date: m[1], time: null }
  // Written with a Bucharest offset, the hour is what it says: until 2026-12-23 a plan was stored with the
  // offset of the day it was made, so a winter plan made in summer carries +03:00.
  const said = /T(\d{2}:\d{2}).*\+0[23]:00$/.exec(String(start))
  if (said) return { date: m[1], time: said[1] }
  // The day key has to come from the same instant as the time, on the same
  // (Bucharest) clock, or a 00:30 event lands on the wrong date.
  const localDay = bucharestDayKey(start)
  if (!localDay) return { date: m[1], time: null }
  return { date: localDay, time: formatTime(start) }
}

/** Notion writes a bare `YYYY-MM-DD` when no time is set and a full ISO datetime
 *  when one is. That single character difference is the whole "do we know the
 *  time" question — never infer a time from a bare date. */
export function hasTimeOf(start) {
  return Boolean(start && String(start).length > 10)
}

/** `Sources` is stored as plain text, one mention per line:
 *      Curatorial │ https://… │ 2026-07-31
 *  Deliberately not a relation: it has to be writable by a skill in one property
 *  patch, readable by a human editing the page directly, and tolerant of a
 *  half-filled line. A `*` prefix marks a mention that is a RECOMMENDATION rather
 *  than a passing reference. */
export function parseSources(text) {
  if (!text || !isStr(text)) return []
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const recommended = line.startsWith('*')
      const parts = (recommended ? line.slice(1) : line).split(/\s*[│|]\s*/)
      const [name, href, date] = parts
      if (!name) return null
      return {
        name: name.trim(),
        url: href && /^https?:\/\//i.test(href.trim()) ? href.trim() : null,
        date: date && /^\d{4}-\d{2}-\d{2}/.test(date.trim()) ? date.trim().slice(0, 10) : null,
        kind: recommended ? 'recommendation' : 'editorial',
      }
    })
    .filter(Boolean)
}

export function fromRadarPage(page) {
  const p = page.properties ?? {}
  const start = dateStart(p.When)
  const sources = parseSources(plain(p.Sources))
  const signals = multi(p.Signals)
  // A row whose Sources carry a recommendation IS recommended — the signal and the
  // provenance can't be allowed to disagree just because one was filled in by hand.
  if (sources.some((s) => s.kind === 'recommendation') && !signals.includes('recommended')) {
    signals.push('recommended')
  }
  const event = normalizeEvent({
    id: page.id,
    key: plain(p.Key),
    name: plain(p.Name) ?? '(fără titlu)',
    start,
    end: dateEnd(p.When),
    hasTime: hasTimeOf(start),
    venue: plain(p.Venue),
    address: plain(p.Address),
    area: select(p.Area),
    category: select(p.Category),
    summary: plain(p.Summary),
    signals,
    cost: number(p.Cost),
    link: url(p.Link),
    tickets: url(p.Tickets),
    image: url(p.Image) ?? firstFileUrl(p.Image),
    organizer: plain(p.Organizer),
    sources,
    confidence: select(p.Confidence) ?? 'reported',
    checked: dateStart(p.Checked),
    origin: 'radar',
    dismissed: checkbox(p.Dismissed),
    dismissedAt: dateStart(p['Dismissed At']),
  })
  // When the skill wrote it: what tells a Check's news apart (run.js).
  event.addedAt = page.created_time ?? null
  return event
}

function firstFileUrl(prop) {
  const file = Array.isArray(prop?.files) ? prop.files[0] : null
  const u = file?.external?.url ?? file?.file?.url
  return isStr(u) ? u : null
}

/** Wanderlist's Findings rows, read so Radar-B can tell what's already saved and
 *  never offer the same thing twice. Mapped into the SAME event shape, so a saved
 *  item takes part in dedupe as just another mention of an event. */
export function fromFindingsPage(page) {
  const p = page.properties ?? {}
  const planned = splitStart(dateStart(p['Planned Date']))
  const expiring = dateStart(p['Date Expiring'])
  const start = planned.time ? bucharestIso(planned.date, planned.time) : planned.date ?? expiring
  return normalizeEvent({
    id: page.id,
    name: plain(p.Name) ?? '(fără titlu)',
    start,
    hasTime: hasTimeOf(start),
    // `Place` in Findings is one field holding venue AND street AND city. It is
    // NOT split here into venue + address: doing so would render the same string
    // twice in the detail view. The venue is the whole of what we know.
    venue: plain(p.Place),
    address: null,
    category: select(p.Category),
    // Without the "📡 Via …" source line an app appended: that's provenance, not
    // part of the summary (shared format, src/shared/findings.js).
    summary: splitSourceLine(plain(p.Description)).body || null,
    signals: multi(p.Tags).filter((t) => ['free', 'ticketed', 'outdoor'].includes(t)),
    cost: number(p.Cost),
    link: url(p.Link),
    // Only a picture by its address: Notion's own files go by a link that lapses within the hour.
    image: p.Photo?.files?.[0]?.external?.url ?? null,
    sources: [{ name: 'Wanderlist', url: page.url ?? null, date: dateStart(p['Date Added']), kind: 'saved' }],
    confidence: 'reported',
    checked: dateStart(p['Date Added']),
    origin: 'wanderlist',
    saved: true,
    // The decisions already made in Wanderlist, carried so Radar-B can show them
    // instead of sending you to another app for your own answer.
    attended: checkbox(p.Attended),
    skipped: checkbox(p.Skipped),
    going: checkbox(p.Going),
    plannedDate: planned.date,
    plannedTime: planned.time,
    dateExpiring: expiring,
    hasTickets: hasFiles(p.Tickets),
  })
}

/** The two user-state columns Radar-B is allowed to write on a Radar row, and
 *  nothing else — see this file's header. `null` clears the date when undoing. */
export function dismissalProps(dismissed, today = new Date()) {
  const iso = bucharestDayKey(today) // the city's date, whatever the device's clock says
  return {
    Dismissed: { checkbox: Boolean(dismissed) },
    'Dismissed At': { date: dismissed ? { start: iso } : null },
  }
}

/** The 🗓️ Suggested events page, kept in place and read for what it uniquely has:
 *  which SOURCE ARTICLES fed the current refresh. Radar-B shows these as the
 *  "where this week came from" line — the article-level provenance that the
 *  event-level Radar rows point back to. */
export function parseSuggestedPage(blocks) {
  const links = []
  let refreshedAt = null
  for (const block of blocks) {
    if (block.type === 'heading_2') {
      const text = (block.heading_2?.rich_text ?? []).map((t) => t.plain_text).join('').trim()
      // The page is an APPEND-ONLY LOG: each run prepends a `## DD luna YYYY`
      // section, and every past weekend keeps its own source table below the
      // current one. Only the first section describes this refresh, so the
      // second heading ends the parse — reading on listed all eight sources
      // once per weekend still on the page (reported 2026-09-13: Buletin,
      // HotNews, B365 … three times over).
      if (text) {
        if (refreshedAt) break
        refreshedAt = text // e.g. "31 iulie 2026"
      }
    }
    const rows = block.type === 'table_row' ? [block.table_row] : []
    for (const row of rows) {
      const cells = (row.cells ?? []).map((cell) => cell.map((t) => t.plain_text).join('').trim())
      const href = (row.cells ?? []).flat().map((t) => t.href).find(Boolean)
      const [source, title] = cells
      if (!source || source.toLowerCase() === 'sursă') continue
      const pending = /nepublicat/i.test(title ?? '')
      links.push({ source: source.replace(/\*/g, '').trim(), title: title ?? '', url: href ?? null, pending })
    }
  }
  return { refreshedAt, links }
}

