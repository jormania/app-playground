import type { Title, Viewing } from '../domain'
import { dayOf, daysApart } from './days'
import { anyOrder } from './infer'
import { epKey, epWords } from './names'
import type { Cell, Item } from './view'

/**
 * What the log can't tell, and no rule can either: the app asks. Each question goes once it is answered, and no answer
 * needs a place of its own: it is a viewing, a mark on the episodes, or what you say of the title.
 */
export type Why = 'first' | 'end' | 'paused' | 'jump'
export interface Doubt { id: string; t: Title; why: Why; /** The episodes it is about; none for a film. */ keys: string[]; /** The day they would have. */ day: string; ask: string }

/** Joined midway this soon after the diary began: what came before was watched before it. */
const EARLY = 14
/** So many short of the end of a season. */
const NEARLY = 2
/** Trakt takes 80% for watched. From here on it may have been the same evening's end. */
const FAR_IN = 60
/** Left alone since. */
const REST = 7

const runWords = (cells: [number, number][]) => { const [a, z] = [cells[0], cells.at(-1)!]; return a[0] === z[0] && a[1] !== z[1] ? `${epWords(...a)} to E${z[1]}` : a[0] === z[0] ? epWords(...a) : `${epWords(...a)} to ${epWords(...z)}` }
const onDay = (day: string, today: string) => `on ${new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })}`
const at = (c: Cell): [number, number] => [c.season, c.episode]

export function doubtsOf(items: Item[], since: string | undefined, today: string): Doubt[] {
  const out: (Doubt & { on: string })[] = []
  for (const i of items) {
    const { t } = i
    const add = (why: Why, cells: [number, number][], day: string, ask: string) => out.push({ id: `${t.id} ${why} ${cells[0]?.join('x') ?? ''}`, t, why, keys: cells.map((c) => epKey(...c)), day, ask, on: day })
    // Paused well into it, and left at that.
    const p = i.stopped
    const paused = !!p && !t.mine.says && p.percent >= FAR_IN && daysApart(dayOf(p.at), today) >= REST
    if (paused) add('paused', p.season === undefined ? [] : [[p.season, p.episode!]], dayOf(p.at), `You were ${p.percent}% into ${p.season === undefined ? 'it' : epWords(p.season, p.episode!)} ${onDay(dayOf(p.at), today)}. Did you finish it?`)
    if (t.kind === 'film' || !i.viewings.length || anyOrder(t, i.viewings)) continue
    const seasons = i.seasons.filter((s) => s.n > 0)
    const noted = (c: Cell): Viewing | undefined => c.viewings[0]
    // The diary joins it midway.
    const s = seasons.find((x) => x.cells.some((c) => c.viewings.length))
    const first = s?.cells.find((c) => c.viewings.length)
    const before = s?.cells.filter((c) => c.state === 'before') ?? []
    if (first && before.length && since && daysApart(since, dayOf(noted(first)!.at)) >= EARLY) { const day = dayOf(noted(first)!.at); add('first', before.map(at), day, `Your diary begins with ${epWords(...at(first))}, ${onDay(day, today)}. Did you watch ${runWords(before.map(at))}?`) }
    // A jump no rule dares to fill.
    const cells = seasons.flatMap((x) => x.cells)
    for (let n = 0; n < cells.length; n++) if (cells[n].state === 'missing') {
      let z = n
      while (cells[z + 1]?.state === 'missing') z++
      const next = cells.slice(z + 1).find((c) => c.viewings.length)
      if (next) { const day = dayOf(noted(next)!.at); add('jump', cells.slice(n, z + 1).map(at), day, `${runWords(cells.slice(n, z + 1).map(at))} ${z > n ? 'aren’t' : 'isn’t'} in your diary, and it’s too big a jump to be sure. Did you watch ${z > n ? 'them' : 'it'}?`) }
      n = z
    }
    // One or two short of the end of a season, and not gone on with.
    const far = cells.filter((c) => c.viewings.length || c.state === 'told').at(-1)
    const long = far && t.details?.seasons?.[far.season - 1]
    if (!paused && far && long && i.state === 'left' && far.episode < long && long - far.episode <= NEARLY && far.episode > NEARLY) {
      const rest = Array.from({ length: long - far.episode }, (_, k): [number, number] => [far.season, far.episode + 1 + k])
      add('end', rest, i.last!, `You were ${rest.length === 1 ? 'one episode' : `${rest.length} episodes`} from the end of season ${far.season} ${onDay(i.last!, today)}. Did you watch ${runWords(rest)}?`)
    }
  }
  return out.sort((a, b) => b.on.localeCompare(a.on) || a.id.localeCompare(b.id)).map(({ on: _, ...d }) => d)
}
