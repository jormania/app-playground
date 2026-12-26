import { WeekStrip as Strip } from '../city/WeekStrip.jsx'
import { words } from '../city/words.js'
import { planMark } from '../city/plans.js'

/** The days ahead, a week at a time, over the same productions the list shows (filters and search apply
 *  here too, so the two never disagree). Each bar is measured against its own week, so it says which nights
 *  are the busy ones whether every venue is showing or only the theatres. `active` is the day you have
 *  scrolled to, and a tap goes to one. `planDays` is off when the list leaves out the days that have only a plan. */
export default function WeekStrip({ density, active, plans, planDays = true, onPick }) {
  if (!density || density.length === 0) return null
  return (
    <Strip
      label="Day by day"
      active={active}
      onPick={onPick}
      days={density.map(({ date, count, kept }) => {
        const planned = plans?.get(date) ?? []
        const going = planned.filter((p) => p.going).length
        return {
          date,
          count,
          kept,
          plan: count || planDays ? planMark(planned) : null,
          title: [count === 0 ? 'Nothing on' : `${count} production${count === 1 ? '' : 's'}`, kept ? words()('inKept', { n: kept }) : null, going ? `${going} going` : null, planned.length > going ? `${planned.length - going} planned` : null].filter(Boolean).join(', '),
        }
      })}
    />
  )
}
