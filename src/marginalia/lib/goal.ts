/**
 * How much you'd like to read, and how far you are: books finished this year, or hours a week. It counts what the Kobo
 * recorded, up to when it was last read, and nothing else: there is no telling what you read since, so nothing here nags.
 */
import { hours, plural } from '../../shared/words'
import type { Goal, Library } from '../domain'
import { yearSoFar } from './insights'

export const MOST: Record<Goal['of'], number> = { books: 366, hours: 70 }
/** Where the form begins. */
export const START: Record<Goal['of'], number> = { books: 12, hours: 3 }
export const isGoal = (x: unknown): x is Goal => { const g = x as Goal | null; return !!g && typeof g === 'object' && (g.of === 'books' || g.of === 'hours') && Number.isInteger(g.n) && g.n >= 0 && g.n <= MOST[g.of] && typeof g.on === 'string' && !Number.isNaN(Date.parse(g.on)) }
/** The one you set, unless you took it back. */
export const goalOf = (lib: Pick<Library, 'goal'>): Goal | undefined => (lib.goal?.n ? lib.goal : undefined)
/** The one said last, on whichever device. */
export const later = (a?: Goal, b?: Goal): Goal | undefined => (!a || (b && b.on > a.on) ? b : a)

const DAY = 86_400_000
/** How far back a week's average looks, and how much of it there has to be. */
const [BACK, ENOUGH] = [28, 6]
/** Seconds a week, by what the Kobo's clock counted between its last readings. Null while they span less than a week. */
export function weekly(lib: Pick<Library, 'past' | 'reading' | 'elsewhere'>): { secs: number; days: number } | null {
  const seen = [lib.reading?.at, lib.elsewhere?.at, lib.past[0]?.at].filter((x): x is string => !!x).sort().at(-1)
  if (!seen) return null
  const back = new Date(Date.parse(seen) - BACK * DAY).toISOString()
  let [secs, from] = [0, seen]
  for (const r of lib.past) {
    // Before the first reading nothing was counted. After one older than it looks back, the time since had nothing in it.
    if (r.first || !r.since || r.at <= back) { const start = r.at <= back ? back : r.at; if (start < from) from = start; break }
    secs += r.news.reduce((n, x) => n + (x.secs ?? 0), 0)
    if (r.since < from) from = r.since
  }
  const days = (Date.parse(seen) - Date.parse(from)) / DAY
  return days < ENOUGH ? null : { secs: Math.round((secs / days) * 7), days: Math.round(days) }
}
export interface Progress { /** How far, in books or in seconds. */ is: number | null; /** Of what. */ of: number; /** Where an even pace would have you by today. For books only. */ even?: number; days?: number; /** In January, what you finished in the whole of last year. */ last?: number }
export function progress(lib: Library, goal: Goal, today: string): Progress {
  if (goal.of === 'hours') { const w = weekly(lib); return { is: w ? w.secs : null, of: goal.n * 3600, days: w?.days } }
  const year = Number(today.slice(0, 4))
  const [first, now, end] = [Date.UTC(year, 0, 1), Date.parse(`${today}T00:00Z`) + DAY, Date.UTC(year + 1, 0, 1)]
  const last = today.slice(5, 7) === '01' ? yearSoFar(lib, `${year - 1}-12-31`).n : 0
  return { ...(last ? { last } : {}), is: yearSoFar(lib, today).n, of: goal.n, even: Math.floor((goal.n * (now - first)) / (end - first)) }
}

/** How it stands, and what puts that in proportion. */
export function goalWords(goal: Goal, p: Progress, today: string): { lead: string; more: string } {
  if (goal.of === 'hours') return p.is === null
    ? { lead: `${plural(goal.n, 'hour')} a week.`, more: 'How far you are shows here once the Kobo has been read at least six days apart.' }
    : { lead: `${p.is < 60 ? 'No reading' : hours(p.is)} a week, of ${goal.n} h.`, more: `The average over the ${plural(p.days!, 'day')} before the Kobo was last read.` }
  const [n, year] = [p.is!, today.slice(0, 4)]
  const lead = `${n} of ${plural(goal.n, 'book')} in ${year}.`
  const last = p.last ? ` You finished ${p.last} in ${Number(year) - 1}.` : ''
  if (n >= goal.n) return { lead, more: n > goal.n ? `That’s ${plural(n - goal.n, 'book')} more than you aimed for.${last}` : `You’ve reached your goal.${last}` }
  const gap = p.even! - n
  return { lead, more: `${plural(goal.n - n, 'book')} to go${gap === goal.n - n ? '' : gap > 0 ? `, and ${plural(gap, 'book')} behind an even pace` : gap < 0 ? `, and ${plural(-gap, 'book')} ahead of an even pace` : ', right on pace'}.${last}` }
}

/* ── between devices ─────────────────────────────────────────────────────── */
const SAID = / ?(?:Reading goal: (\d+) (books a year|hours a week)|No reading goal), said (\S+?Z)\./
/** As it stands in Notion, after when the Kobo was last read. */
export const sayGoal = (g: Goal) => `${g.n ? `Reading goal: ${g.n} ${g.of === 'books' ? 'books a year' : 'hours a week'}` : 'No reading goal'}, said ${g.on}.`
export function readGoal(said: string): Goal | undefined {
  const m = SAID.exec(said)
  const g = m && { of: m[2] === 'hours a week' ? 'hours' as const : 'books' as const, n: Number(m[1] ?? 0), on: m[3] }
  return isGoal(g) ? g : undefined
}
/** What is said under the books' name in Notion, with the goal that stands now. */
export const withGoal = (said: string, goal?: Goal) => [said.replace(SAID, '').trim(), goal && sayGoal(goal)].filter(Boolean).join(' ')
