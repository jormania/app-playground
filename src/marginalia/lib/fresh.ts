/**
 * What an author has brought out lately, out of Open Library's catalogue. Its dates are those of the entries, so a new
 * printing of an old book looks new there, and one name can be several people. What is offered here has to pass:
 * the author is alive, it is the same person whose book you have, it is mainly theirs, in the language you read, and
 * nothing older goes by that title. That loses one now and then, and it seldom offers a wrong one.
 */
import { bareOf, bareTitle, letters, MARC, sameName, sameWork, search, searchPeople, type Asking, type Doc, type Idea } from './openLibrary'

/** Since the beginning of last year, and what has been announced for the next. */
export const isNew = (year: number | undefined, thisYear: number) => year !== undefined && year >= thisYear - 1 && year <= thisYear + 1
const FIELDS = 'key,title,author_name,author_key,first_publish_year,edition_count,cover_i,language,isbn,ratings_average,ratings_count'
/** Which books a language's publishers number, for entries that don't say what they are in. */
const NUMBERED: Record<string, RegExp> = { en: /^(978)?[01]\d{9}$|^9798/, fr: /^(978)?2\d{9}$|^97910/, de: /^(978)?3\d{9}$/, ro: /^(978)?(973|606)\d{7}$/, es: /^(978)?84\d{8}$/, it: /^(978)?88\d{8}$|^97912/, nl: /^(978)?90\d{8}$/, pl: /^(978)?83\d{8}$/, pt: /^(978)?(972|989|85|65)\d+$/ }
/** Put together from what was there already, or printed again for an occasion. */
const AGAIN = /\b(collected|complete|selected|essential|works|novels|box ?set|books? set|sets?|collection|omnibus|anniversary|annotated|deluxe|illustrated|edition|editions|hardcover|paperback|boxed|classics?|bilingual|summary|study guide|graphic novel|journal|calendar|notebook|screenplay)\b|\badventures$/
const key = (title: string) => bareOf(letters(bareTitle(title)))

export async function newBy(author: string, have: readonly { title: string }[], lang: string, thisYear: number, how: Asking = {}): Promise<Idea[]> {
  // Whoever is dead has only old books coming out again. The one with the most to their name is the one meant.
  const them = (await searchPeople(author, how)).filter((p) => p.name && sameName(p.name, author)).sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0))
  // Osamu Dazai's largest entry says nothing of his life, and a smaller one that he died in 1948.
  if (them[0]?.death_date || (!them[0]?.birth_date && them.some((p) => p.death_date))) return []
  const q = `author:"${author.replace(/"/g, '')}"`
  const latest = (await search({ q: `${q} first_publish_year:[${thisYear - 1} TO ${thisYear + 1}]`, fields: FIELDS, limit: '100' }, how)).filter((d) => isNew(d.first_publish_year, thisYear))
  if (!latest.length) return []
  const older = await search({ q, fields: FIELDS, sort: 'editions', limit: '300' }, how)
  return sortOut(author, have, lang, thisYear, latest, older)
}
/** Which key the name has in an entry. */
const keysIn = (d: Doc, author: string) => (d.author_name ?? []).flatMap((n, i) => (sameName(n, author) && d.author_key?.[i] ? [d.author_key[i]] : []))
export function sortOut(author: string, have: readonly { title: string }[], lang: string, thisYear: number, latest: Doc[], older: Doc[]): Idea[] {
  const theirs = older.filter((d) => keysIn(d, author).length)
  // The one who wrote what you have. Two people of one name are two entries, and so, sadly, is now and then one person.
  const mine = theirs.filter((d) => d.title && have.some((b) => sameWork({ title: d.title!, author }, { ...b, author })))
  const them = new Set((mine.length ? mine : theirs.slice(0, 1)).flatMap((d) => keysIn(d, author)))
  const old = [...older.filter((d) => d.title && (d.first_publish_year ?? 0) < thisYear - 1).map((d) => ({ t: key(d.title!), n: d.edition_count ?? 1, long: (d.first_publish_year ?? 0) < thisYear - 9 })), ...have.map((b) => ({ t: key(b.title), n: 1, long: true }))].filter((o) => o.t)
  // One stray entry can carry a wrong date from the last few years (What We Can Know, "2021"): it doesn't outweigh the book itself.
  const known = (t: string, n: number) => old.some((o) => (o.long || o.n >= n) && (o.t === t || (o.t.length > 5 && t.startsWith(`${o.t} `)) || (t.length > 5 && o.t.startsWith(`${t} `))))
  const spoken = (d: Doc) => (d.language?.length ? d.language.includes(MARC[lang] ?? '') : !!d.isbn?.some((n) => NUMBERED[lang]?.test(n)))
  /** Of one title, all its entries together. */
  const printings = new Map<string, number>()
  for (const d of latest) { const t = key(d.title ?? ''); printings.set(t, (printings.get(t) ?? 0) + (d.edition_count ?? 1)) }
  const by = new Map<string, Doc>()
  for (const d of latest) {
    const t = key(d.title ?? '')
    // Theirs first: a foreword to somebody else's book has their name in it too.
    if (!t || !d.key || !d.author_name?.length || !sameName(d.author_name[0], author) || !keysIn(d, author).some((k) => them.has(k)) || !spoken(d) || AGAIN.test(letters(d.title!)) || / \/ /.test(d.title!) || known(t, printings.get(t) ?? 1)) continue
    // Somebody else's book as much as theirs, and nothing else to vouch for it.
    if (d.author_name.length > 1 && !d.cover_i && (d.edition_count ?? 1) < 2) continue
    // Two entries for one book: the one with a picture, and then with more printings.
    const weight = (x: Doc) => (x.cover_i ? 1000 : 0) + (x.edition_count ?? 0)
    const was = by.get(t)
    if (!was || weight(d) > weight(was)) by.set(t, d)
  }
  return [...by.values()].sort((a, b) => b.first_publish_year! - a.first_publish_year! || Number(!!b.cover_i) - Number(!!a.cover_i)).map((d) => ({
    key: d.key!, title: d.title!, author, year: d.first_publish_year!, ...(d.ratings_average && (d.ratings_count ?? 0) >= 5 ? { rating: Math.round(d.ratings_average * 10) / 10 } : {}), ...(d.cover_i ? { cover: d.cover_i } : {}),
  }))
}
