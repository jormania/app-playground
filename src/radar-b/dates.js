// Temporal reasoning: which lens an event belongs to, and how to say "when" in
// prose.
//
// **Every calendar question is answered in Bucharest.** "Today", "this weekend",
// "has this already started" are questions about the city's wall clock, not about
// whichever timezone the browser happens to be in — a phone still on London time
// after a trip, a laptop set to UTC, or a test runner. So:
//
//   • An INSTANT (now, a timed event's start) is converted to Bucharest calendar
//     parts with Intl (`bucharestParts`), never read with getDate()/getHours().
//   • A CALENDAR DAY is carried as a Date at local midnight of that y-m-d, used
//     only as a container for year/month/day (getFullYear/getMonth/getDate/
//     getDay are timezone-proof on it), and moved with `addDays`, which steps the
//     calendar rather than adding 24h. Adding 86 400 000 ms across a daylight-
//     saving change lands at 23:00 or 01:00 and pushed "tomorrow" off by a day
//     on the last Sunday of March and of October (regression-tested).
//   • Distances between days go through `daysBetween`, which compares y-m-d in
//     UTC and so cannot be 23 or 25 hours long.
//
// The machine's UTC date is never a stand-in for Bucharest's: between 00:00 and
// 03:00 in Bucharest it is still yesterday in UTC.

export const LENSES = ['tonight', 'tomorrow', 'weekend', 'week', 'later']
export const TIME_ZONE = 'Europe/Bucharest'

const DAY_MS = 86400000

/** These functions are pure and are called from tests and from non-React code
 *  without a translator. Rather than making `t` required everywhere, they fall
 *  back to Romanian — the app's source language — when none is passed. */
const FALLBACK_RO = {
  'date.noDate': 'fără dată',
  'date.today': 'azi',
  'date.tomorrow': 'mâine',
  'date.yesterday': 'ieri',
  'date.daysAgo': 'acum {n} zile',
  'date.until': 'până pe {date}',
  'date.since': 'din {date}',
  'date.from': 'de pe {date}',
  'date.todayHeading': 'Azi',
  'date.tomorrowHeading': 'Mâine',
  'date.noDateHeading': 'Fără dată',
}

function fallbackT(k, v) {
  let s = FALLBACK_RO[k] ?? k
  for (const [name, val] of Object.entries(v ?? {})) s = s.replace(`{${name}}`, val)
  return s
}

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** Bucharest wall-clock parts of an instant. */
export function bucharestParts(instant) {
  const d = instant instanceof Date ? instant : new Date(instant)
  if (Number.isNaN(d.getTime())) return null
  const p = {}
  for (const { type, value } of partsFormat.formatToParts(d)) p[type] = value
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hh: Number(p.hour) % 24, mm: Number(p.minute) }
}

/** `YYYY-MM-DD` of an instant, in Bucharest. */
export function bucharestDayKey(instant) {
  const p = bucharestParts(instant)
  return p ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : null
}

/** Bucharest's calendar day for an instant, as a calendar-day Date (see header).
 *  Named for the old browser-local helper it replaces; every caller passes an
 *  instant (`now`). */
export function startOfDay(instant) {
  return parseDay(bucharestDayKey(instant))
}
export const todayOf = startOfDay

/** Step a calendar day by `n` days. DST-proof: it moves the date, not the clock. */
export function addDays(day, n) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + n)
}

/** Whole calendar days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a, b) {
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS)
}

/** A Bucharest wall-clock time on a Bucharest day, as an ISO string with the
 *  offset that applies on that date (+03:00 in summer, +02:00 in winter). */
export function bucharestIso(key, hhmm) {
  const [y, m, d] = String(key).split('-').map(Number)
  const [hh, mm] = String(hhmm).split(':').map(Number)
  for (const off of [3, 2]) {
    const p = bucharestParts(new Date(Date.UTC(y, m - 1, d, hh - off, mm)))
    if (p && p.y === y && p.m === m && p.d === d && p.hh === hh && p.mm === mm) {
      return `${key}T${pad(hh)}:${pad(mm)}:00+0${off}:00`
    }
  }
  return `${key}T${pad(hh)}:${pad(mm)}:00` // a time skipped by the clock change
}

/** `YYYY-MM-DD` of a calendar-day Date. */
export function dayKey(d) {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

function pad(n) { return String(n).padStart(2, '0') }

/** A bare `YYYY-MM-DD` (or the date part of anything longer) as a calendar day. */
export function parseDay(iso) {
  if (!iso) return null
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

/** True when a Notion date value carries a time (a full ISO datetime) rather
 *  than a bare day. */
export function isDateTime(iso) {
  return Boolean(iso) && String(iso).length > 10
}

/** The Bucharest calendar day a Notion date value falls on.
 *
 *  A bare `YYYY-MM-DD` IS the day. A datetime is an instant, and its day has to
 *  come from the instant: Notion keeps whatever offset a value was written with,
 *  so a 00:30 concert written as `…T22:30:00Z` the evening before used to be
 *  filed under that evening by a string slice. */
export function dayOf(iso) {
  if (!iso) return null
  if (!isDateTime(iso)) return parseDay(iso)
  const key = bucharestDayKey(iso)
  return key ? parseDay(key) : parseDay(iso)
}

/** The last day of the CALENDAR week `now` falls in — Sunday, Monday-start.
 *
 *  "Săptămâna asta" used to mean a rolling seven days (`today + 7`), which on a
 *  Friday swept in the *following* weekend: a festival on the 28th showed under
 *  "this week" when today was the 21st. A calendar week is what the label
 *  actually promises, so on Friday the lens ends on Sunday and next weekend
 *  correctly falls to "Mai încolo". */
export function endOfWeek(now = new Date()) {
  const today = startOfDay(now)
  const dow = today.getDay() // 0 Sun … 6 Sat
  return addDays(today, dow === 0 ? 0 : 7 - dow)
}

/** The Friday→Sunday window containing or following `now`. During Fri/Sat/Sun it
 *  is the CURRENT weekend, not the next one — asking "what's on this weekend" on
 *  a Saturday must not skip to next Friday. */
export function weekendRange(now = new Date()) {
  const today = startOfDay(now)
  const dow = today.getDay() // 0 Sun … 6 Sat
  let friday
  if (dow === 0) friday = addDays(today, -2) // Sunday: this weekend started Friday
  else if (dow === 6) friday = addDays(today, -1)
  else friday = addDays(today, 5 - dow)
  return { from: friday, to: addDays(friday, 2) }
}

/** An exhibition the source tagged as a long run but gave no closing date.
 *
 *  Without this it was a one-day event on its opening day, and vanished the day
 *  after — the exact thing the Running lens exists to prevent. Its end is NOT
 *  invented: the span keeps `to === from` and carries `openEnded`, and every
 *  reader that needs a closing date (the "until" prose, Wanderlist's expiry, the
 *  calendar export) treats it as unknown. */
export function isOpenEnded(event) {
  return Boolean(event?.start) && !event.end && (event.signals ?? []).includes('long-run')
}

/** An event's occupied day range; null when undated. `openEnded` — see above. */
export function spanOf(event) {
  const start = dayOf(event.start)
  if (!start) return null
  const end = dayOf(event.end)
  const to = end && end >= start ? end : start
  return { from: start, to, openEnded: !end && isOpenEnded(event) }
}

function touches(span, from, to) {
  return span.from.getTime() <= to.getTime() && (span.openEnded || span.to.getTime() >= from.getTime())
}

/** A long run — an exhibition, a months-long installation. These are the events a
 *  date-first stream buries, so they get their own lens rather than appearing
 *  once on their opening day and never again.
 *
 *  The threshold has to make the label TRUE: `long-run` renders as "se vede
 *  oricând" / "see it anytime", it pulls the event out of the day groups into
 *  the `Oricând` section, and it sinks the event's rank — all three of which say
 *  "no hurry". At the old four-day floor a film with a five-day cinema run
 *  qualified, so Radar-B told you to take your time about something leaving in
 *  four days, and buried it under the exhibitions while it did.
 *
 *  Eight days is the honest line, and it states a rule you can check: it is
 *  still on in a week, so it spans another weekend and you really can go some
 *  other day. A weekend festival or a short run stays in the day stream, where
 *  each of its days is a date you might act on. */
export function isLongRun(event, minDays = 8) {
  const span = spanOf(event)
  if (!span) return false
  if (span.openEnded) return true
  return daysBetween(span.from, span.to) >= minDays - 1
}

export function isRunningNow(event, now = new Date()) {
  const span = spanOf(event)
  if (!span || !isLongRun(event)) return false
  const today = startOfDay(now)
  return span.from <= today && (span.openEnded || span.to >= today)
}

export function isPast(event, now = new Date()) {
  const span = spanOf(event)
  if (!span || span.openEnded) return false
  return span.to < startOfDay(now)
}

/** A single-day event with a CONFIRMED start time that has already passed.
 *
 *  It is not upcoming any more, so it leaves every forward-looking lens. It is not
 *  declared over either — no source gave an end time, and none is inferred — so
 *  the Today lens keeps it reachable under its own "started earlier" heading
 *  rather than among the things still to come. A date-only event never counts as
 *  started: with no hour, it is eligible all day. */
export function hasStarted(event, now = new Date()) {
  if (!event.hasTime || !event.start || !isDateTime(event.start)) return false
  const span = spanOf(event)
  if (!span || span.to.getTime() !== span.from.getTime() || span.openEnded) return false
  const at = new Date(event.start).getTime()
  return Number.isFinite(at) && at <= now.getTime()
}

/** Days left until a dated run closes, counting today; null without a real end
 *  date (single days, undated, open-ended runs). 0 = closes today. */
export function daysLeft(event, now = new Date()) {
  const span = spanOf(event)
  if (!span || span.openEnded || span.to.getTime() === span.from.getTime()) return null
  const today = startOfDay(now)
  if (span.from > today) return null // not open yet: "closing" isn't the news
  const n = daysBetween(today, span.to)
  return n >= 0 ? n : null
}

/** A run in its last week: the case where "see it anytime" stops being true. */
export const CLOSING_SOON_DAYS = 7
export function isClosingSoon(event, now = new Date()) {
  const n = daysLeft(event, now)
  return n !== null && n < CLOSING_SOON_DAYS
}

/** Days until something open now closes, by either app's word for it, or null. */
export function closesIn(event, now = new Date()) {
  const n = daysLeft(event, now)
  if (n !== null || !event.dateExpiring || !isRunningNow(event, now)) return n
  const last = parseDay(event.dateExpiring)
  const left = last ? daysBetween(startOfDay(now), last) : -1
  return left >= 0 ? left : null
}
/** Worth saying about a run you have kept: still time to pick a day. */
export const CLOSING_NOTE_DAYS = 14

/** Which temporal lens an event falls under. An event can legitimately answer to
 *  several (a festival running Fri–Sun is in `tonight` on Friday AND `weekend`),
 *  so this returns a SET rather than one bucket — forcing a single answer is what
 *  makes calendar UIs lose things. */
export function lensesFor(event, now = new Date()) {
  const span = spanOf(event)
  const out = new Set()
  if (!span) { out.add('later'); return out } // undated: standing recommendations live at the back
  if (isPast(event, now)) return out
  // Started earlier today: no longer upcoming in any lens. Today keeps it
  // reachable (search.js shows it under its own heading), nothing else does.
  if (hasStarted(event, now)) { out.add('tonight'); return out }

  const today = startOfDay(now)
  const tomorrow = addDays(today, 1)
  const weekend = weekendRange(now)
  const weekEnd = endOfWeek(now)

  if (touches(span, today, today)) out.add('tonight')
  if (touches(span, tomorrow, tomorrow)) out.add('tomorrow')
  if (touches(span, weekend.from, weekend.to)) out.add('weekend')
  if (touches(span, today, weekEnd)) out.add('week')
  // "Later" means forward-looking — something to come back to once this week is
  // done. An exhibition that has already opened isn't later, it's now: once it's
  // isRunningNow, `running` is its one dedicated home (checked separately by
  // search.js's inView), so it doesn't also sit in "later" claiming you should
  // wait. This was the one pairing where two lenses could show the exact same
  // card under the exact same "Oricând" heading with nothing to tell them apart —
  // unlike tonight/weekend/week, which legitimately share events by design.
  if ((span.openEnded || span.to > weekEnd) && !isRunningNow(event, now)) out.add('later')
  return out
}

// Month and weekday names per language. Kept here rather than in i18n.js because
// they're indexed by Date.getMonth()/getDay() — an ordered array, not a lookup of
// named keys — and because `formatWhen` needs them synchronously in pure code
// that has no React context to read from.
const MONTHS = {
  ro: ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
    'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'],
  en: ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'],
}
const DAYS = {
  ro: ['duminică', 'luni', 'marți', 'miercuri', 'joi', 'vineri', 'sâmbătă'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
}

/** English writes "3 September" the same way Romanian writes "3 septembrie", so
 *  one day-then-month order serves both — no per-language date grammar needed. */
function months(lang) { return MONTHS[lang] ?? MONTHS.ro }
function days(lang) { return DAYS[lang] ?? DAYS.ro }

/** 'HH:MM' on Bucharest's wall clock — 24h, Romania doesn't use am/pm. Not the
 *  browser's: a phone still on another timezone must not move a 19:00 concert. */
export function formatTime(iso) {
  const p = bucharestParts(iso)
  return p ? `${pad(p.hh)}:${pad(p.mm)}` : null
}

/** "When" as a human would say it, never as a database would print it. Precision
 *  is only ever as high as the underlying data: no time means no time shown. */
export function formatWhen(event, now = new Date(), t = null) {
  const tr = t ?? fallbackT
  const lang = tr('__lang__') === '__lang__' ? 'ro' : tr('__lang__')
  const span = spanOf(event)
  if (!span) return tr('date.noDate')

  const today = startOfDay(now)
  const time = event.hasTime && event.start && isDateTime(event.start) ? formatTime(event.start) : null

  // Open-ended: a start and nothing else. Said as exactly that — "since 3
  // November" — never with a closing date nobody published.
  if (span.openEnded) {
    return tr(span.from <= today ? 'date.since' : 'date.from', { date: dayMonth(span.from, lang) })
  }

  const multiDay = span.to > span.from
  if (multiDay) {
    const running = span.from <= today && span.to >= today
    if (running) return tr('date.until', { date: dayMonth(span.to, lang) })
    return `${dayMonth(span.from, lang)} – ${dayMonth(span.to, lang)}`
  }

  const daysOut = daysBetween(today, span.from)
  let label
  if (daysOut === 0) label = tr('date.today')
  else if (daysOut === 1) label = tr('date.tomorrow')
  else if (daysOut > 1 && daysOut < 7) label = days(lang)[span.from.getDay()]
  else label = dayMonth(span.from, lang)
  return time ? `${label}, ${time}` : label
}

export function dayMonth(d, lang = 'ro') {
  return `${d.getDate()} ${months(lang)[d.getMonth()]}`
}

/** Heading for a day group in the stream. */
export function dayHeading(key, now = new Date(), t = null) {
  const tr = t ?? fallbackT
  const lang = tr('__lang__') === '__lang__' ? 'ro' : tr('__lang__')
  const d = parseDay(key)
  if (!d) return tr('date.noDateHeading')
  const daysOut = daysBetween(startOfDay(now), d)
  if (daysOut === 0) return `${tr('date.todayHeading')} · ${dayMonth(d, lang)}`
  if (daysOut === 1) return `${tr('date.tomorrowHeading')} · ${dayMonth(d, lang)}`
  return `${cap(days(lang)[d.getDay()])} · ${dayMonth(d, lang)}`
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1) }

/** How stale a row is, in days since it was last verified. Null when never
 *  checked — "unknown" and "fresh" must not render the same. */
export function stalenessDays(event, now = new Date()) {
  const checked = dayOf(event.checked)
  if (!checked) return null
  return Math.max(0, daysBetween(checked, startOfDay(now)))
}

/** How long ago the freshest row in a pool was verified, in days.
 *
 *  This is the honest answer to "when was this last refreshed", and it is
 *  deliberately derived from the events themselves rather than from the 🗓️
 *  Suggested events page. That page's first heading is a WEEKEND RANGE someone
 *  wrote ("11 - 13 septembrie 2026") — it says which weekend was covered, not
 *  when the data was checked — and reading it needs a second Notion page the
 *  app may not have access to at all (sharing the Radar database with an
 *  integration does not share its parent page). When that read fails the whole
 *  freshness line silently disappears, which is indistinguishable from "nothing
 *  published yet". `Checked` is on every Radar row, survives the merge
 *  (dedupe.js keeps the most recent), and means exactly what the line claims.
 *
 *  Null when no event carries a check date. */
export function poolFreshnessDays(events, now = new Date()) {
  let best = null
  for (const event of events ?? []) {
    const days = stalenessDays(event, now)
    if (days !== null && (best === null || days < best)) best = days
  }
  return best
}

export function relativeDays(n, t = null) {
  const tr = t ?? fallbackT
  if (n === null || n === undefined) return null
  if (n === 0) return tr('date.today')
  if (n === 1) return tr('date.yesterday')
  return tr('date.daysAgo', { n })
}
