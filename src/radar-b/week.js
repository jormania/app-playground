import { isClosed } from '../shared/findings.js'
import { buildStream } from './search.js'
import { addDays, dayKey, daysBetween, formatTime, isPast, isRunningNow, spanOf, startOfDay } from './dates.js'
import { cardBadges, signalsFor } from './signals.js'
import { weeksFrom } from '../city/useDays.js'
import { words } from '../city/words.js'
import { planMark } from '../city/plans.js'
import { dayKeyOf } from '../city/ledger.js'

/**
 * The days ahead for the week strip, in whole weeks up to the last one with something on it, and what
 * is on each. Built from the stream itself, so a tap always lands on what was counted: long runs and
 * what has already started are on no day here either. The honey part of a
 * day's bar is what is recommended. `plans` is a Map of day → what Wanderlist has planned;
 * `planDays` is off when the list leaves out the days that have only a plan.
 */
export function weekAhead(pool, { filters, now, intake, dismissed, t, lang, plans, planDays = true, foldKept = false }) {
  const byDay = new Map(buildStream(pool, { view: 'ahead', filters, now, intake, dismissed, foldKept }).days.map((d) => [d.key, d]))
  const last = [...byDay.keys()].at(-1) ?? ''
  return weeksFrom(dayKey(startOfDay(now)), last).map((date) => {
    const { events = [], kept = [] } = byDay.get(date) ?? {}
    const good = events.filter((e) => cardBadges(e).includes('recommended')).length
    const planned = plans?.get(date) ?? []
    const going = planned.filter((p) => p.going).length
    return {
      date,
      count: events.length,
      kept: kept.length,
      plan: events.length || planDays ? planMark(planned) : null,
      parts: [{ kind: 'recommended', n: good }, { kind: 'plain', n: events.length - good }],
      title: [t('week.count', { n: events.length }), kept.length ? words(lang)('inKept', { n: kept.length }) : null, good ? t('week.recommended', { n: good }) : null, going ? t('week.going', { n: going }) : null, planned.length > going ? t('week.planned', { n: planned.length - going }) : null].filter(Boolean).join(', '),
    }
  })
}

/** What Wanderlist has planned, by day: `Map(day → [{ id, name, time, going }])`. */
export function plansByDay(saved) {
  const out = new Map()
  for (const e of saved ?? []) {
    if (!e.plannedDate || isClosed(e)) continue
    if (!out.has(e.plannedDate)) out.set(e.plannedDate, [])
    out.get(e.plannedDate).push({ id: e.findingsId ?? e.id, name: e.name, time: e.plannedTime ?? null, going: Boolean(e.going) })
  }
  for (const list of out.values()) list.sort((a, b) => String(a.time ?? '99').localeCompare(String(b.time ?? '99')))
  return out
}

/** The pool as the other two apps read it (src/city/ledger.js). A run of more than a week is `running`:
 *  open whenever you like, so it belongs to no evening. */
export function toLedger(events, now) {
  return events.filter((e) => !isPast(e, now)).map((e) => {
    const span = spanOf(e)
    const running = !span || span.openEnded || isRunningNow(e, now) || daysBetween(span.from, span.to) > 7
    const dates = []
    if (!running) for (let d = span.from; d <= span.to; d = addDays(d, 1)) dates.push(dayKeyOf(d))
    return {
      id: e.id, title: e.name, venue: e.venue ?? null, dates, running, kind: e.category ?? null,
      time: e.hasTime && e.start ? formatTime(e.start) : null, good: signalsFor(e).includes('recommended'), kept: Boolean(e.saved), image: e.image ?? null,
    }
  })
}
