/**
 * Holds Marginalia's prize winners (src/marginalia/data/prizes.ts) against what the prizes themselves say, and adds the
 * winners that have come since. All are read off the prizes' own sites but the Pulitzer: that one refuses to be read by a
 * program, so there Wikidata and Wikipedia both have to say the same.
 *
 *   node scripts/check-prizes.mjs           compares everything, and fails on any difference
 *   node scripts/check-prizes.mjs --write   also adds what is new, and the day it was checked
 *
 * An old winner that no longer agrees is never changed by itself: it fails, and somebody looks. So does a source that
 * can't be read, since a check that quietly skips is one nobody finds out is off (.github/workflows/prizes.yml).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PRIZES } from '../src/marginalia/data/prizes.ts'

export const FILE = fileURLToPath(new URL('../src/marginalia/data/prizes.ts', import.meta.url))
const ENTITIES = { amp: '&', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' }
const plain = (html) => html.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m)
/** The words of a page, a line for each piece of text. */
export const linesOf = (html) => plain(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n')).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
/** Two spellings of one title or name are one: case, accents, articles, dots and what stands in brackets don't count. */
export const bare = (s) => s.replace(/\s*\(.*?\)/g, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ł/g, 'l').replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|an?) /, '').replace(/ /g, '')
const surnames = (names) => names.split(/,| & | and /).map((n) => bare(n.trim().split(' ').at(-1) ?? '')).filter((n) => n.length > 1 && !/^(jr|sr|translator)$/.test(n))

/** The Booker's own full lists: a year, "Winner:" (or "Winners:"), then "title by author" once or twice, then the shortlist. */
export function fromBooker(html) {
  const [lines, out] = [linesOf(html), []]
  for (let i = 0; i < lines.length; i++) {
    if (!/^(19|20)\d\d$/.test(lines[i]) || !/^(joint )?winners?\b/i.test(lines[i + 1] ?? '')) continue
    const year = Number(lines[i])
    const rest = []
    for (let j = i + 1; j < lines.length && j < i + 40 && !/^(shortlist|longlist)/i.test(lines[j]) && !/^(19|20)\d\d$/.test(lines[j]); j++) rest.push(lines[j])
    const text = rest.join(' ').replace(/^(joint )?winners?:?\s*/i, '')
    for (const m of text.matchAll(/(.+?) by (.+?)(?:\s*,? translated .*?)?\s*\(([^()]*)\)\s*(?:and |, |; )?/g)) out.push({ year, title: m[1].trim(), author: m[2].replace(/[\s,]+$/, '') })
  }
  return out
}
/** A year of the Hugos: what is marked as the winner under Best Novel, both where there was a tie. */
export function fromHugo(html) {
  // The address of one page says another year than the page.
  const year = Number(/<title>\s*((?:19|20)\d\d) Hugo/.exec(html)?.[1])
  const list = /<(?:strong|b|h\d)\b[^>]*>\s*Best (?:Professional )?Novel\b[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/i.exec(html)?.[1] ?? ''
  return [...list.matchAll(/<li[^>]*winner[^>]*>([\s\S]*?)<\/li>/g)].flatMap(([, item]) => {
    const [, title, rest] = /<(?:em|strong|b|i)>([\s\S]*?)<\/(?:em|strong|b|i)>([\s\S]*)/.exec(item) ?? []
    const author = title && linesOf(rest).join(' ').replace(/^\s*(?:,|by)\s*/, '').replace(/\s*[[(].*$/, '')
    return year && author ? [{ year, title: linesOf(title).join(' '), author }] : []
  })
}
/** A year of the Nebulas, by its own count: the year a book came out, and not the next one, when it is given. */
export function fromNebula(html) {
  const year = Number(/\b((?:19|20)\d\d) Nebula Award Winners/.exec(html)?.[1])
  const novels = html.split(/<h2 class="winner-cluster-title">/).slice(1).find((x) => /^\s*Novel\s*</.test(x)) ?? ''
  return novels.split('winner-entry-row').slice(1).flatMap((row) => {
    const title = /work-title-link">([\s\S]*?)<\/a>/.exec(row)?.[1]
    const authors = [...row.matchAll(/finalists\/\?author=[^>]*>([\s\S]*?)<\/a>/g)].map((m) => linesOf(m[1]).join(' '))
    return year && title && authors.length ? [{ year, title: linesOf(title).join(' '), author: authors.join(', ') }] : []
  })
}
/** The Women's Prize: the latest with their years on its front page, and a page for each winner that says which year it was. */
export function fromWomens(html) {
  const lines = linesOf(html)
  const out = []
  for (let i = lines.indexOf('Previous Winners') + 1; i > 0 && /^(19|20)\d\d:$/.test(lines[i] ?? ''); i += 3) out.push({ year: Number(lines[i].slice(0, 4)), title: lines[i + 1], author: lines[i + 2] })
  return out
}
export const womensBooks = (html) => [...html.matchAll(/<a href="(https:\/\/womensprize\.com\/library\/[^"]+)">(?:(?!<\/a>)[\s\S])*?<h5>([\s\S]*?)<\/h5>\s*<p>([\s\S]*?)<\/p>/g)].map(([, at, title, author]) => ({ at, title: linesOf(title).join(' '), author: linesOf(author).join(' ') }))
export const womensYear = (html) => Number(/Winner of the ((?:19|20)\d\d) Women['’]s Prize for Fiction/.exec(plain(html))?.[1])

/** The Pulitzer's table on Wikipedia: the winners are the ones in bold, and two of one year share its cell. */
export function fromWikipedia(text) {
  let year = 0
  return text.split(/\n\|-[^\n]*/).flatMap((row) => {
    const own = /^![^\n]*?((?:19|20)\d\d)\]\]/m.exec(row)?.[1]
    if (own) year = Number(own)
    const title = /'''''(.+?)'''''/.exec(row)?.[1].replace(/\[\[(?:[^\]|]*\|)?|\]\]/g, '').trim()
    const author = /\n\|\s*(?:\[\[(?:[^\]|]*\|)?([^\]]+)\]\]|([^\n|{[]+))/.exec(row)
    return year && title && author ? [{ year, title, author: (author[1] ?? author[2]).trim() }] : []
  })
}

const get = async (url) => {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'user-agent': 'prize-list-check/1.0' }, signal: AbortSignal.timeout(40_000) }).catch((e) => ({ ok: false, status: e.name }))
    if (r.ok) return r.text()
    if (i === 4) throw new Error(`${new URL(url).host} answered ${r.status}`)
    await new Promise((done) => setTimeout(done, 4000 * 2 ** i))
  }
}
const BOOKER = 'https://thebookerprizes.com/the-booker-library/features/full-list-of-'
const HUGO = 'https://www.thehugoawards.org/hugo-history/'
const NEBULA = 'https://sfwa.org/nebulas/winners/'
const WOMENS = 'https://womensprize.com/prizes/womens-prize-for-fiction/'
/** It was the prize "for the Novel" until 1947, and is "for Fiction" since. */
const PULITZER = ['Q1155483', 'Q833633']
/** Who or what got them, by year: sometimes the book stands there, sometimes whoever wrote it. */
const wikidata = async (prizes) => {
  const q = `SELECT DISTINCT ?n ?y WHERE { VALUES ?prize { ${prizes.map((p) => `wd:${p}`).join(' ')} } ?w p:P166 ?s ; rdfs:label ?n . ?s ps:P166 ?prize ; pq:P585 ?d . FILTER(LANG(?n) IN ("en", "mul")) BIND(YEAR(?d) AS ?y) }`
  return JSON.parse(await get(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`)).results.bindings.map((x) => ({ year: Number(x.y.value), name: x.n.value }))
}
/** Every winner by the sources, for each prize. */
export async function read() {
  const each = async (of, fn) => { const out = []; for (let i = 0; i < of.length; i += 6) out.push(...(await Promise.all(of.slice(i, i + 6).map(fn))).flat()); return out }
  const hugo = async () => each([...new Set([...(await get(HUGO)).matchAll(/hugo-history\/((?:19|20)\d\d)-hugo-awards(?:-\d)?\//g)].map((m) => m[0].slice(13, -1)))], async (y) => fromHugo(await get(`${HUGO}${y}/`)))
  const nebula = async () => each([...new Set([...(await get(NEBULA)).matchAll(/<option value="((?:19|20)\d\d)"/g)].map((m) => m[1]))], async (y) => fromNebula(await get(`${NEBULA}?yr=${y}`)))
  const womens = async () => {
    const [front, all] = await Promise.all([get(WOMENS).then(fromWomens), get(`${WOMENS}previous-prizes/`).then(womensBooks)])
    const older = await each(all.filter((b) => !front.some((w) => bare(w.author) === bare(b.author) && bare(w.title) === bare(b.title))), async ({ at, title, author }) => [{ year: womensYear(await get(at)), title, author }])
    return [...front, ...older.filter((w) => w.year && !front.some((x) => x.year === w.year))]
  }
  const pulitzer = async () => {
    const [facts, page] = await Promise.all([wikidata(PULITZER), get('https://en.wikipedia.org/w/index.php?title=Pulitzer_Prize_for_Fiction&action=raw').then(fromWikipedia)])
    return page.filter((w) => facts.some((f) => f.year === w.year && (bare(f.name) === bare(w.title) || bare(f.name) === bare(w.author) || surnames(f.name).some((n) => surnames(w.author).includes(n)))))
  }
  const [booker, international, hugos, pulitzers, nebulas, women] = await Promise.all([get(`${BOOKER}booker-prize-winners-shortlisted-and-longlisted-authors`).then(fromBooker), get(`${BOOKER}international-booker-prize-winners-shortlisted-authors-and-their-books`).then(fromBooker), hugo(), pulitzer(), nebula(), womens()])
  return { booker, international: international.filter((w) => w.year >= 2016), pulitzer: pulitzers, womens: women, hugo: hugos, nebula: nebulas }
}
const agrees = (w, x) => w.year === x.year && [w.title, ...(w.also ? [w.also] : [])].some((t) => { const [p, q] = [bare(t), bare(x.title)]; return p === q || (Math.min(p.length, q.length) > 7 && (p.startsWith(q) || q.startsWith(p))) }) && surnames(w.author).some((n) => surnames(x.author).includes(n))
/** What is new, what a source has no more or otherwise, and what no source confirms. */
export function compare(ours, theirs) {
  const missing = theirs.filter((x) => !ours.some((w) => agrees(w, x)))
  const newest = Math.max(...ours.map((w) => w.year))
  return { fresh: missing.filter((x) => x.year > newest), other: missing.filter((x) => x.year <= newest), unconfirmed: ours.filter((w) => !theirs.some((x) => agrees(w, x))) }
}
const quoted = (s) => `'${s.replace(/'/g, '’')}'`
/** The new ones at the end of their prize, and the day. */
export function written(source, fresh, day) {
  let s = source.replace(/(PRIZES_READ_ON = ')[^']*/, `$1${day}`)
  for (const [id, xs] of Object.entries(fresh)) {
    if (!xs.length) continue
    const at = s.indexOf('\n  ]) }', s.indexOf(`id: '${id}'`))
    s = `${s.slice(0, at)}\n    ${xs.map((x) => `[${x.year}, ${quoted(x.title)}, ${quoted(x.author)}],`).join(' ')}${s.slice(at)}`
  }
  return s
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const theirs = await read()
  const fresh = {}
  let wrong = 0
  const say = (w) => `${w.year} ${w.title}, ${w.author}`
  for (const p of PRIZES) {
    const c = compare(p.of, theirs[p.id])
    fresh[p.id] = c.fresh
    wrong += c.other.length + c.unconfirmed.length
    console.log(`${p.name}: ${p.of.length} here, ${theirs[p.id].length} by the sources, ${p.of.length - c.unconfirmed.length} confirmed`)
    for (const x of c.fresh) console.log(`  new: ${say(x)}`)
    for (const x of c.other) console.log(`  not here: ${say(x)}`)
    for (const x of c.unconfirmed) console.log(`  not confirmed: ${say(x)}`)
  }
  const news = Object.values(fresh).flat().length
  if (process.argv.includes('--write') && !wrong) writeFileSync(FILE, written(readFileSync(FILE, 'utf8'), fresh, new Date().toISOString().slice(0, 10)))
  if (wrong || (news && !process.argv.includes('--write'))) process.exitCode = 1
}
