// One event as an .ics file, generated in the browser. No backend, no new
// serverless function, no stored calendar: the file is built from the event on
// screen and handed to the phone, which opens it in its calendar app.
//
// The file says no more than the event does:
//   • A confirmed start time is written as a Bucharest wall-clock time
//     (`TZID=Europe/Bucharest`, with the zone's rules included so any client can
//     resolve it). No end time is written for it — none was published, and
//     RFC 5545 lets a timed event stand without one.
//   • A date with no time is an all-day entry. A run of days is one all-day entry
//     spanning them. DTEND there is the day AFTER the last day only because the
//     format's all-day end is exclusive; it encodes the source's own last date.
//   • Nothing is exported for an event whose date is too uncertain to be worth a
//     calendar slot: undated, open-ended (no closing date published), or marked
//     `uncertain` by the skill (a title and a date in an article).

import { spanOf, dayOf, dayKey, addDays, bucharestParts, isDateTime, TIME_ZONE } from './dates.js'
import { placeFor } from './wanderlist.js'

/** Why an event can't be exported, or null when it can. */
export function exportBlocker(event) {
  const span = event ? spanOf(event) : null
  if (!span) return 'undated'
  if (span.openEnded) return 'openEnded'
  if (event.confidence === 'uncertain') return 'uncertain'
  return null
}

export function canExport(event) {
  return exportBlocker(event) === null
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, newline. */
export function escapeText(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/** Fold a content line at 75 octets (UTF-8), continuation lines starting with a
 *  space. Never splits a multi-byte character. */
export function foldLine(line) {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 75) return line
  const out = []
  let cur = ''
  let curBytes = 0
  let limit = 75
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (curBytes + b > limit) {
      out.push(cur)
      cur = ''
      curBytes = 0
      limit = 74 // the leading space of a continuation line counts
    }
    cur += ch
    curBytes += b
  }
  if (cur) out.push(cur)
  return out.map((l, i) => (i === 0 ? l : ` ${l}`)).join('\r\n')
}

function pad(n) { return String(n).padStart(2, '0') }
function ymd(d) { return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` }

function utcStamp(instant) {
  const d = new Date(instant)
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
}

/** Europe/Bucharest's rules (EU: last Sunday of March 03:00 → +03, last Sunday of
 *  October 04:00 → +02), so a client without a timezone database still places
 *  the time correctly. */
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TIME_ZONE}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0300',
  'TZNAME:EEST',
  'DTSTART:19970330T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0300',
  'TZOFFSETTO:+0200',
  'TZNAME:EET',
  'DTSTART:19971026T040000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
]

/** The event's own page: tickets first, then its link. Never an article from
 *  the source list — the same rule as the Wanderlist draft (wanderlist.js). */
export function officialUrl(event) {
  return event.tickets || event.link || null
}

function description(event) {
  const parts = []
  if (event.summary) parts.push(event.summary)
  const url = officialUrl(event)
  if (url) parts.push(url)
  const names = (event.sources ?? []).filter((s) => s.kind !== 'saved').map((s) => s.name)
  if (names.length) parts.push(`Radar-B · ${[...new Set(names)].join(', ')}`)
  return parts.join('\n\n')
}

/** The full .ics text for one event, or null when it can't be exported. `now`
 *  stamps DTSTAMP. Lines end in CRLF, as the format requires. */
export function toIcs(event, now = new Date()) {
  if (!canExport(event)) return null
  const span = spanOf(event)
  const timed = event.hasTime && isDateTime(event.start) && span.from.getTime() === span.to.getTime()
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//app-playground//Radar-B//RO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  if (timed) lines.push(...VTIMEZONE)
  lines.push('BEGIN:VEVENT')
  const uid = String(event.radarId ?? event.id ?? event.key ?? event.name).replace(/[^\w.-]/g, '')
  lines.push(`UID:${uid}@radar-b`)
  lines.push(`DTSTAMP:${utcStamp(now)}`)
  if (timed) {
    const p = bucharestParts(event.start)
    lines.push(`DTSTART;TZID=${TIME_ZONE}:${p.y}${pad(p.m)}${pad(p.d)}T${pad(p.hh)}${pad(p.mm)}00`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd(span.from)}`)
    lines.push(`DTEND;VALUE=DATE:${ymd(addDays(span.to, 1))}`)
  }
  lines.push(`SUMMARY:${escapeText(event.name)}`)
  const place = placeFor(event)
  if (place) lines.push(`LOCATION:${escapeText(place)}`)
  const url = officialUrl(event)
  if (url) lines.push(`URL:${url}`)
  const desc = description(event)
  if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`)
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}

/** A plain anchor's href for the file. A data: URL rather than a blob: one so it
 *  can sit on a real `<a href download>` with no script in the tap — the same
 *  rule as every other action in the detail view (RADAR_B.md §19: a scripted
 *  open is swallowed in Android's Custom Tab). */
export function icsHref(event, now = new Date()) {
  const text = toIcs(event, now)
  return text ? `data:text/calendar;charset=utf-8,${encodeURIComponent(text)}` : null
}

export function icsFilename(event) {
  const start = dayOf(event.start)
  const slug = String(event.name ?? 'event')
    .normalize('NFD').replace(/[̀-̧̦ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'event'
  return `${start ? `${dayKey(start)}-` : ''}${slug}.ics`
}
