import { formatHuman, keyToDate, todayKey } from './dates.js'
import { isClosed } from '../shared/findings.js'
import { planMark } from '../city/plans.js'
import { weeksFrom } from '../city/useDays.js'

/** The day an open item belongs to: when it is planned, or else its last day. Null once both are behind
 *  you, or if it has neither. An item planned for Saturday doesn't come up again on the Sunday it ends. */
export function dayOf(entry, today) {
  if (isClosed(entry)) return null
  if (entry.plannedDate && entry.plannedDate >= today) return entry.plannedDate
  if (entry.dateExpiring && entry.dateExpiring >= today) return entry.dateExpiring
  return null
}

/** The day you meant to go has passed, and it is still open: an exhibition you haven't caught yet. */
export const isStillOn = (e, today) => Boolean(!isClosed(e) && e.plannedDate && e.plannedDate < today && e.dateExpiring && e.dateExpiring >= today)

/** Its day has gone by and nobody has said what happened: attended, or skipped. */
export const isOver = (e, today) => !isClosed(e) && Boolean(e.plannedDate || e.dateExpiring) && !dayOf(e, today)

/** "Tomorrow", "Saturday", "Sat 4 January": a day as Marquee and Radar-B head theirs. */
export function dayTitle(key, today) {
  const n = Math.round((keyToDate(key) - keyToDate(today)) / 86400000)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n < 7) return formatHuman(key).split(',')[0]
  const d = keyToDate(key)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', ...(d.getFullYear() !== keyToDate(today).getFullYear() ? { year: 'numeric' } : {}) })
}

const byTime = (a, b) => String(a.plannedTime || '99').localeCompare(String(b.plannedTime || '99')) || String(a.name).localeCompare(String(b.name))
const latest = (e) => e.plannedDate || e.dateExpiring || e.dateAdded || ''

/**
 * The list by day, as the other two city apps have theirs: each day ahead with what is on it, then what
 * you missed your day for and can still catch, the first to close first, then what has no date yet, what slipped by,
 * what you have been to and what you skipped. `[{ day, title, entries }]`; only the days
 * ahead have a `day`.
 */
export function byDay(entries, today = todayKey()) {
  const days = new Map(), still = [], none = [], past = [], done = [], skipped = []
  for (const e of entries ?? []) {
    const day = dayOf(e, today)
    if (isStillOn(e, today)) still.push(e)
    else if (day) { if (!days.has(day)) days.set(day, []); days.get(day).push(e) }
    else if (e.attended) done.push(e)
    else if (e.skipped) skipped.push(e)
    else if (isOver(e, today)) past.push(e)
    else none.push(e)
  }
  const back = (a, b) => latest(b).localeCompare(latest(a))
  return [
    ...[...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, title: dayTitle(day, today), entries: list.sort(byTime) })),
    { title: 'Still on', still: true, entries: still.sort((a, b) => a.dateExpiring.localeCompare(b.dateExpiring) || byTime(a, b)) },
    { title: 'No date yet', entries: none.sort((a, b) => String(b.dateAdded ?? '').localeCompare(String(a.dateAdded ?? ''))) },
    { title: 'Past', entries: past.sort(back) },
    { title: 'Attended', entries: done.sort(back) },
    { title: 'Skipped', entries: skipped.sort(back) },
  ].filter((g) => g.entries.length)
}

/** The days ahead for the week strip, in whole weeks: a filled stop for a day you are going, an open one
 *  for a day only planned, a rose diamond for a last day. Something still on counts on the day it closes, and
 *  a tap there goes to its row (`data-last`). */
export function weekAhead(entries, today) {
  const on = new Map()
  for (const e of entries ?? []) {
    const day = dayOf(e, today)
    if (day) on.set(day, [...(on.get(day) ?? []), e])
  }
  const last = [...on.keys()].sort().at(-1) ?? ''
  return weeksFrom(today, last).map((date) => {
    const list = on.get(date) ?? []
    const going = list.filter((e) => e.plannedDate === date && e.going).length
    const planned = list.filter((e) => e.plannedDate === date && !e.going).length
    // Its last day, unless that is simply the evening it is planned for.
    const expiring = list.filter((e) => e.dateExpiring === date && e.plannedDate !== date).length
    const words = [going && `${going} going`, planned && `${planned} planned`, expiring && `${expiring} expiring`].filter(Boolean)
    return {
      date,
      count: list.length,
      parts: [{ kind: 'going', n: going }, { kind: 'planned', n: planned }, { kind: 'expires', n: expiring }],
      plan: planMark(list.filter((e) => e.plannedDate === date)),
      title: words.join(', ') || 'Nothing planned',
    }
  })
}
