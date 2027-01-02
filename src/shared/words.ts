/** Dates and sizes as a person writes them. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
/** Sizes in the billions a card is sold by, so they add up to what is printed on it. */
export const gb = (bytes: number) => { const n = bytes / 1e9; return n >= 10 ? `${Math.round(n)}\u00a0GB` : n >= 1 ? `${n.toFixed(1)}\u00a0GB` : `${Math.round(bytes / 1e6)}\u00a0MB` }
/** A number and its unit stay on one line. */
export const hours = (secs: number) => { const m = Math.round(secs / 60); return m < 60 ? `${m}\u00a0min` : `${Math.floor(m / 60)}\u00a0h${m % 60 ? ` ${m % 60}\u00a0min` : ''}` }
const at = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d) }
export function dayWords(day: string, today: string, month: 'long' | 'short' = 'long'): string {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) return ''
  const n = Math.round((at(today).getTime() - at(day).getTime()) / 86_400_000)
  if (n === 0) return 'today'
  if (n === 1) return 'yesterday'
  if (n > 1 && n < 7) return `${n} days ago`
  return at(day).toLocaleDateString('en-GB', { day: 'numeric', month, ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })
}
/** "on 18 December", but "yesterday" and "3 days ago". Takes what `dayWords` says. */
export const onDay = (words: string) => (/^\d+ [A-Z]/.test(words) ? `on ${words}` : words)
/** "a, b and c" */
export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
