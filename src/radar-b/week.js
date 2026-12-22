import { buildStream } from './search.js'
import { addDays, dayKey, startOfDay } from './dates.js'
import { cardBadges } from './signals.js'

/** The lenses that group by day, nearest first. */
const DAY_LENSES = ['tonight', 'tomorrow', 'week', 'later']

/**
 * The next seven days for the week strip: what is on each one, and `view`, the first lens whose
 * stream has a group for that day, so a tap always lands on what was counted. Built from the
 * stream itself: long runs and what has already started are not on a day here either.
 * One mark per event, up to three, recommendations first.
 */
export function weekAhead(pool, { filters, now, intake, dismissed, t }) {
  const byDay = new Map()
  for (const view of DAY_LENSES) {
    for (const day of buildStream(pool, { view, filters, now, intake, dismissed }).days) {
      if (!byDay.has(day.key)) byDay.set(day.key, { view, events: day.events })
    }
  }
  return Array.from({ length: 7 }, (_, i) => {
    const date = dayKey(addDays(startOfDay(now), i))
    const { view = null, events = [] } = byDay.get(date) ?? {}
    const good = events.filter((e) => cardBadges(e).includes('recommended')).length
    return {
      date,
      view,
      count: events.length,
      marks: events.slice(0, 3).map((_, n) => (n < good ? 'recommended' : 'plain')),
      title: [t('week.count', { n: events.length }), good ? t('week.recommended', { n: good }) : null].filter(Boolean).join(', '),
    }
  })
}
