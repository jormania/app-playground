/** What ends before four in the morning belongs to the evening before. */
export const NIGHT = 4
const two = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
/** The day a viewing counts for, where you are. */
export const dayOf = (at: string): string => (at.length === 10 ? at : dayKey(new Date(Date.parse(at) - NIGHT * 3_600_000)))
/** "21:40", or nothing where only the day is known. */
export const timeOf = (at: string): string => { if (at.length === 10) return ''; const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}` }
/** A moment as it comes back from Notion, which keeps no seconds. */
export const toMinute = (iso: string): string => `${new Date(iso).toISOString().slice(0, 16)}:00.000Z`
const noon = (day: string) => new Date(`${day}T12:00:00`)
export const daysApart = (a: string, b: string) => Math.round((noon(b).getTime() - noon(a).getTime()) / 86_400_000)
export const addDays = (day: string, n: number) => { const d = noon(day); d.setDate(d.getDate() + n); return dayKey(d) }
export const addMonths = (month: string, n: number) => { const d = noon(`${month}-01`); d.setMonth(d.getMonth() + n); return dayKey(d).slice(0, 7) }
export const daysIn = (month: string) => { const d = noon(`${month}-01`); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() }
/** Weeks from Monday, with the days of other months left empty. */
export function weeksOf(month: string): (string | null)[][] {
  const first = (noon(`${month}-01`).getDay() + 6) % 7
  const cells = [...Array<null>(first).fill(null), ...Array.from({ length: daysIn(month) }, (_, i) => `${month}-${two(i + 1)}`)]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
}
export const monthName = (month: string, how: 'long' | 'short' = 'long') => noon(`${month}-01`).toLocaleDateString('en-GB', how === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' })
export const longDay = (day: string) => noon(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
