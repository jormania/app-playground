/** How a day's plans in Wanderlist mark it in the week: filled once you are going to one of them, a ring
 *  while they are only planned, nothing without any. The same in all three apps. */
export const planMark = (plans) => (plans?.some((p) => p.going) ? 'going' : plans?.length ? 'planned' : null)

/**
 * A list by day, with the days of the week strip that have a plan and nothing listed put in where they
 * belong, so a marked day always has somewhere to go. `keyOf` reads a day's date, `make` builds an empty one.
 */
export function withPlanDays(days, strip, plans, keyOf, make) {
  const there = new Set(days.map(keyOf))
  const more = strip.filter((date) => plans.get(date)?.length && !there.has(date)).map(make)
  return more.length ? [...days, ...more].sort((a, b) => keyOf(a).localeCompare(keyOf(b))) : days
}
