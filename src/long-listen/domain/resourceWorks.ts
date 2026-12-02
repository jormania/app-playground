import type { ProgrammeItem, Resource } from './types'
import { fold, surname } from './identity'
import { workOverlap } from '../spotify/match'

export interface ResourcesForWork {
  /** The work they are about, in the programme's running order; undefined for the week as a whole. */
  item?: ProgrammeItem
  resources: Resource[]
}

/**
 * The further reading set under the works it is about (December 2026): a list
 * of titles from four publications read as disjointed items, and it was hard
 * to tell which article was about which work. Each link is placed by what the
 * curator said it serves (`relatesTo`) and its own title: the work whose title
 * it names best, helped by the composer's name. A link about the week's idea,
 * or one that can't be placed with confidence, goes under the week as a whole.
 * Works in running order; the week's links last.
 */
export function resourcesByWork(items: ProgrammeItem[], resources: Resource[]): ResourcesForWork[] {
  const byItem = new Map<string, Resource[]>()
  const general: Resource[] = []
  for (const r of resources) {
    const text = `${r.relatesTo ?? ''} ${r.title}`
    const folded = ` ${fold(text)} `
    let best: { item: ProgrammeItem; score: number } | undefined
    for (const item of items) {
      const named = workOverlap(item.proposed.work, text)
      const composer = folded.includes(` ${surname(item.proposed.composer)} `) ? 0.5 : 0
      const score = named + composer
      // A title half named, or the composer with something of the title: never the composer alone, when
      // two of their works are in the week.
      if ((named >= 0.5 || (composer && named > 0)) && (!best || score > best.score)) best = { item, score }
    }
    // The composer alone places it, but only when the week has one work of theirs.
    if (!best) {
      const theirs = items.filter((i) => folded.includes(` ${surname(i.proposed.composer)} `))
      if (theirs.length === 1) best = { item: theirs[0], score: 0.5 }
    }
    if (best) byItem.set(best.item.id, [...(byItem.get(best.item.id) ?? []), r])
    else general.push(r)
  }
  const out: ResourcesForWork[] = items.filter((i) => byItem.has(i.id)).map((item) => ({ item, resources: byItem.get(item.id)! }))
  if (general.length) out.push({ resources: general })
  return out
}
