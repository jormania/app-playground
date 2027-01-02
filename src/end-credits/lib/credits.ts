import { nameKey } from './names'

/**
 * Who is in it. Stremio's catalogue names three actors a title and no more, so the others come from Wikidata, which is
 * open, needs no key and knows titles by their number on IMDb. Nothing but those numbers is sent.
 */
const WIKIDATA = 'https://query.wikidata.org/sparql'
/** As many titles as are asked about in one go. */
export const AT_ONCE = 40
/** As many names as are kept of a cast: some series list every guest they ever had. */
const MOST = 30
export interface Credits { /** The best known first: Wikidata has no order of its own. */ cast: string[]; /** Who directed it. */ by: string[] }
/** By number on IMDb. What isn't there is not in it. */
export type AskCredits = (imdb: string[]) => Promise<Map<string, Credits>>

/** In the order it is written: left to itself, Wikidata starts from every actor there is, and gives up. */
const question = (imdb: string[]) => `SELECT ?imdb ?as ?who ?en ?any ?known WHERE { hint:Query hint:optimizer "None" .
VALUES ?imdb { ${imdb.map((n) => `"${n}"`).join(' ')} } ?title wdt:P345 ?imdb .
{ ?title wdt:P161 ?who . BIND("cast" AS ?as) } UNION { ?title wdt:P725 ?who . BIND("cast" AS ?as) } UNION { ?title wdt:P57 ?who . BIND("by" AS ?as) }
?who wikibase:sitelinks ?known . OPTIONAL { ?who rdfs:label ?en . FILTER(LANG(?en) = "en") } OPTIONAL { ?who rdfs:label ?any . FILTER(LANG(?any) = "mul") } }`

/** Names as the catalogue writes them, "J.K." and not "J. K.", or one person would be two. */
export function creditsFrom(answer: any): Map<string, Credits> {
  const rows: any[] = Array.isArray(answer?.results?.bindings) ? answer.results.bindings : []
  const out = new Map<string, Credits>()
  const known = (r: any) => Number(r.known?.value) || 0
  for (const r of [...rows].sort((a, b) => known(b) - known(a))) {
    const [imdb, name] = [r.imdb?.value, String(r.en?.value ?? r.any?.value ?? '').replace(/,/g, ' ').replace(/\s+/g, ' ').replace(/(?<=\b\p{Lu}\.) (?=\p{Lu}\.)/gu, '').trim()]
    if (!imdb || !name) continue
    const c = out.get(imdb) ?? { cast: [], by: [] }
    const at = r.as?.value === 'by' ? c.by : c.cast
    if (!at.includes(name)) at.push(name)
    out.set(imdb, c)
  }
  return out
}
export const askCredits: AskCredits = async (imdb) => {
  const numbers = imdb.filter((n) => /^tt\d+$/.test(n))
  if (!numbers.length) return new Map()
  const r = await fetch(`${WIKIDATA}?format=json&query=${encodeURIComponent(question(numbers))}`, { signal: AbortSignal.timeout(40_000) })
  if (!r.ok) throw new Error(`Wikidata answered ${r.status}.`)
  return creditsFrom(await r.json())
}

/** The leads as the catalogue has them, then the rest. The one source may have the surname first and the other last: it is one person. */
export function together(leads: string[] | undefined, rest: string[] | undefined, most = MOST): string[] | undefined {
  const by = new Map<string, string>()
  for (const n of [...(leads ?? []), ...(rest ?? [])]) { const k = nameKey(n).split(' ').sort().join(' ') || n; if (!by.has(k)) by.set(k, n) }
  return by.size ? [...by.values()].slice(0, most) : undefined
}
