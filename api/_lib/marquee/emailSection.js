// Renders Marquee's changes as a section of Wanderlist's own reminder
// email, rather than a second email of its own — one nightly message, not two
// competing for attention. See api/wanderlist-remind.js for where this splices
// in.

import { CHANGE, CHANGE_LABEL } from './diff.js'
import { seatsNote } from './shared.js'
import { addDays, dayName, howSoon, zonedTodayKey } from '../reminders.js'

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}

const HEADING = {
  [CHANGE.RETURNED]: 'Back, and you were watching',
  [CHANGE.TICKETS_OPENED]: 'Tickets just went on sale',
  [CHANGE.CANCELLED]: 'Gone from the programme',
  [CHANGE.SOLD_OUT]: 'Sold out',
  [CHANGE.NEW]: 'New on the programme',
}

/** One row per show and kind, its nights together, in the order the diff gives the kinds. */
export function groupChanges(changes) {
  const kinds = new Map()
  for (const c of changes ?? []) {
    if (!kinds.has(c.kind)) kinds.set(c.kind, new Map())
    const rows = kinds.get(c.kind)
    const id = c.production ?? `${c.venue}::${c.title}`.toLowerCase()
    if (!rows.has(id)) rows.set(id, { title: c.title, venue: c.venue, nights: [] })
    rows.get(id).nights.push(c)
  }
  return [...kinds].map(([kind, rows]) => ({
    kind,
    rows: [...rows.values()].map((r) => ({ ...r, nights: r.nights.sort((a, b) => `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`)) })),
  }))
}

const NIGHTS_SHOWN = 3

/** "Mon 4 January, 15:30 and 20:00 · Wed 6 January, 18:00 · 2 more dates". */
function whenOf(nights, today) {
  const days = new Map()
  for (const n of nights) if (n.date) days.set(n.date, [...(days.get(n.date) ?? []), n.time].filter(Boolean))
  const said = [...days].slice(0, NIGHTS_SHOWN).map(([date, times]) => [dayName(date, today), times.join(' and ')].filter(Boolean).join(', '))
  const more = days.size - NIGHTS_SHOWN
  return [...said, ...(more > 0 ? [`${more} more date${more === 1 ? '' : 's'}`] : [])].join(' · ')
}

/** What a new or reopened night still offers; the other headings have already said it. */
function ticketsOf(kind, nights) {
  if (kind === CHANGE.CANCELLED || kind === CHANGE.SOLD_OUT) return ''
  const open = nights.filter((n) => n.ticketState === 'open')
  const note = seatsNote((open[0] ?? nights[0]).seatsLeft)
  if (note) return note
  if (kind !== CHANGE.NEW) return ''
  if (open.length) return 'tickets on sale'
  return nights.every((n) => n.ticketState === 'sold-out') ? 'already sold out' : ''
}

function rowOf(kind, row, today) {
  return {
    title: row.title,
    link: row.nights.find((n) => n.link)?.link ?? null,
    when: whenOf(row.nights, today),
    soon: howSoon(row.nights[0].date, today),
    where: [row.venue, ticketsOf(kind, row.nights)].filter(Boolean).join(' · '),
  }
}

/**
 * What the run failed to do, in sentences — §9.89.
 *
 * A check that reached fourteen of seventeen venues has told you about fourteen
 * venues, and an email that reports only the changes it found reads exactly like
 * one from a complete run. That is the whole bug: not that a run can be
 * truncated, but that a truncated one was indistinguishable from a clean one.
 * So the shortfall is stated in the same breath as the findings, and — this is
 * the load-bearing part — it is enough on its own to make the email worth
 * sending on a night when nothing changed at all.
 */
function troubleLines({ truncated, writeFailures } = {}) {
  const lines = []
  if (truncated) {
    lines.push(`The venue check did not finish: ${truncated.checked} of ${truncated.total} venues were checked before it ran out of time.`)
    lines.push(`Not checked, so nothing below can speak for them: ${truncated.skipped.join(', ')}. Next run starts with them.`)
  }
  if (writeFailures?.length) {
    lines.push(`Notion refused the bookkeeping write for: ${writeFailures.join(', ')} — those rows still show an older result.`)
  }
  return lines
}

/**
 * `{ text, html }` for `buildReminderEmail` to place above its signature, or empty strings when there is
 * nothing to say. Each show is three short lines: its name, when that is and how far off, and where.
 * `since` is when the check before this one ran, which is what "changed" is measured from.
 */
export function marqueeEmailSection(changes, trouble = {}, { today = zonedTodayKey(), since = null, origin = '' } = {}) {
  const groups = groupChanges(changes).map((g) => ({ heading: HEADING[g.kind], rows: g.rows.map((r) => rowOf(g.kind, r, today)) }))
  const troubles = troubleLines(trouble)
  if (groups.length === 0 && troubles.length === 0) return { text: '', html: '' }

  const last = since && zonedTodayKey(new Date(since))
  const from = !last ? 'the last check' : last === today ? 'the check earlier today' : last === addDays(today, -1) ? 'yesterday’s check' : `the check on ${dayName(last, today)}`
  const intro = groups.length ? 'What changed at your venues' : 'Nothing changed at the venues that were checked — but:'
  const foot = `Marquee reads your venues’ pages every evening. This is what differs from ${from}.`
  const app = `${origin}/marquee-react.html`

  const text = [
    intro,
    ...groups.map((g) => [g.heading.toUpperCase(), ...g.rows.map((r) => [`• ${r.title}`, [r.when, r.soon && `(${r.soon})`].filter(Boolean).join(' '), r.where, r.link].filter(Boolean).join('\n  '))].join('\n\n')),
    ...troubles.map((l) => `⚠ ${l}`),
    foot,
    ...(origin ? [`Open Marquee: ${app}`] : []),
  ].join('\n\n')

  const quiet = 'color:#6b6150;font-size:0.9em'
  const html = `<p style="margin:0 0 4px">${esc(intro)}</p>` + groups.map((g) =>
    `<p style="margin:18px 0 6px;${quiet}"><b>${esc(g.heading)}</b></p>` + g.rows.map((r) =>
      `<p style="margin:0 0 14px;line-height:1.45"><b>${r.link ? `<a href="${esc(r.link)}">${esc(r.title)}</a>` : esc(r.title)}</b>` +
      `<br>${esc(r.when)}${r.soon ? ` · <b>${esc(r.soon)}</b>` : ''}<br><span style="${quiet}">${esc(r.where)}</span></p>`).join('')).join('') +
    troubles.map((l) => `<p style="margin:6px 0;color:#a8442a">⚠ ${esc(l)}</p>`).join('') +
    `<p style="margin:18px 0 6px;${quiet}">${esc(foot)}${origin ? ` <a href="${esc(app)}">Open Marquee</a>` : ''}</p>`

  return { text, html }
}

/** What you asked to hear about leads the subject, whatever else the evening holds. Null when nothing came back. */
export function returnedSubject(changes) {
  const back = [...new Map((changes ?? []).filter((c) => c.kind === CHANGE.RETURNED).map((c) => [c.production ?? c.title, c])).values()]
  if (!back.length) return null
  return back.length === 1 ? `Tickets are back: “${back[0].title}”, ${back[0].venue}` : `Tickets are back for ${back.length} shows you were watching`
}

/** The subject line for a night where Marquee has news but Wanderlist has
 *  nothing due — otherwise the base email's own subject (about what's due
 *  tomorrow) stays exactly as Wanderlist built it.
 *
 *  An unfinished run leads, even over a ticket opening: the changes are the
 *  point on a normal night, but on this one the more important fact is that the
 *  list they were drawn from is incomplete. */
export function marqueeOnlySubject(changes, { truncated } = {}) {
  if (truncated) return `Marquee: the venue check ran out of time (${truncated.checked}/${truncated.total})`
  if (changes.length === 0) return 'Marquee: the venue check had trouble'
  const groups = groupChanges(changes)
  const shows = groups.reduce((n, g) => n + g.rows.length, 0)
  if (shows === 1) return `Marquee: “${groups[0].rows[0].title}” — ${CHANGE_LABEL[groups[0].kind]}`
  const count = (g) => g.kind === CHANGE.TICKETS_OPENED ? `tickets for ${g.rows.length} show${g.rows.length === 1 ? '' : 's'}` : `${g.rows.length} ${g.kind === CHANGE.CANCELLED ? 'gone' : CHANGE_LABEL[g.kind]}`
  return `Marquee: ${groups.map(count).join(', ')}`
}
