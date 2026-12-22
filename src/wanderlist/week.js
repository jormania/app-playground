import { keyToDate, todayKey } from './dates.js'

/** The next seven days for the week strip: a filled stop for a day you are going, an open one for a
 *  day only planned, a coral diamond for a last day. What is attended is behind you and left out. */
export function weekAhead(entries, today) {
  const start = keyToDate(today)
  const ahead = (entries ?? []).filter((e) => !e.attended)
  return Array.from({ length: 7 }, (_, i) => {
    const date = todayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
    const going = ahead.filter((e) => e.plannedDate === date && e.going).length
    const planned = ahead.filter((e) => e.plannedDate === date && !e.going).length
    const expiring = ahead.filter((e) => e.dateExpiring === date).length
    const words = [going && `${going} going`, planned && `${planned} planned`, expiring && `${expiring} expiring`].filter(Boolean)
    return {
      date,
      // The agenda lists an item once a day, whether it is planned, expiring or both.
      count: ahead.filter((e) => e.plannedDate === date || e.dateExpiring === date).length,
      // One of each kind before a second of any, so three marks never hide a last day.
      marks: [going && 'going', planned && 'planned', expiring && 'expires', going > 1 && 'going', planned > 1 && 'planned'].filter(Boolean).slice(0, 3),
      title: words.join(', ') || 'Nothing planned',
    }
  })
}
