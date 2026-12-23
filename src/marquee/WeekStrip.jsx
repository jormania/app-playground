import { WeekStrip as Strip } from '../city/WeekStrip.jsx'

/** The days ahead, a week at a time, over the same productions the list shows (filters and search apply
 *  here too, so the two never disagree). Each bar is measured against its own week, so it says which nights
 *  are the busy ones whether every venue is showing or only the theatres. `active` is the day you have
 *  scrolled to, and a tap goes to one. */
export default function WeekStrip({ density, active, plans, onPick }) {
  if (!density || density.length === 0) return null
  return (
    <Strip
      label="Day by day"
      active={active}
      onPick={onPick}
      days={density.map(({ date, count }) => {
        const planned = plans?.get(date)?.length ?? 0
        return {
          date,
          count,
          plan: planned > 0,
          title: [count === 0 ? 'Nothing on' : `${count} production${count === 1 ? '' : 's'}`, planned ? `${planned} planned` : null].filter(Boolean).join(', '),
        }
      })}
    />
  )
}
