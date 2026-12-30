/**
 * What a book's own file says: its subjects, its chapters by name and where each begins, how many words it has,
 * its cover. An EPUB is a zip, and a zip says at its end where everything is, so only the pieces that are needed
 * are read from the Kobo, never the whole file. Comics (CBZ) are zips too: pages and a first picture.
 */
import { openingIn } from './openings'
import type { Chapter } from '../domain'
import { plainText, yearIn } from './kobo'

export interface FromFile { subjects: string[]; year?: number; words?: number; pages?: number; chapters: Chapter[]; /** Where every file of it begins, those that name no chapter too. */ starts?: [string, number][]; cover?: Blob; series?: string; seriesNo?: number; isbn?: string; language?: string; /** Its first paragraph or two. */ begins?: string }
interface Entry { name: string; method: number; packed: number; size: number; at: number }

/** What is in a zip, by name: as it is written, or else without its capitals and with its accents in one form. A zip made on another system can spell a name its own way. */
class Names extends Map<string, Entry> {
  private plain = new Map<string, string>()
  private static of = (n: string) => n.normalize('NFC').toLowerCase()
  set(name: string, e: Entry) { this.plain.set(Names.of(name), name); return super.set(name, e) }
  get(name: string) { return super.get(name) ?? super.get(this.plain.get(Names.of(name)) ?? '') }
  has(name: string) { return super.has(name) || this.plain.has(Names.of(name)) }
}
const bytesOf = async (f: Blob, from: number, to: number) => new Uint8Array(await f.slice(from, to).arrayBuffer())
/** The list at the end of a zip. Null where it isn't one, or is of the kind over 4 GB. */
export async function zipOf(file: Blob): Promise<Map<string, Entry> | null> {
  const tail = await bytesOf(file, Math.max(0, file.size - 65_558), file.size)
  let e = -1
  for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { e = i; break }
  if (e < 0) return null
  const v = new DataView(tail.buffer)
  const [size, at] = [v.getUint32(e + 12, true), v.getUint32(e + 16, true)]
  if (at === 0xffffffff || at + size > file.size || size > 40_000_000) return null
  const dir = await bytesOf(file, at, at + size)
  const d = new DataView(dir.buffer)
  const out = new Names()
  for (let i = 0; i + 46 <= dir.length && d.getUint32(i, true) === 0x02014b50;) {
    const [n, x, c] = [d.getUint16(i + 28, true), d.getUint16(i + 30, true), d.getUint16(i + 32, true)]
    const name = new TextDecoder().decode(dir.subarray(i + 46, i + 46 + n))
    if (!name.endsWith('/')) out.set(name, { name, method: d.getUint16(i + 10, true), packed: d.getUint32(i + 20, true), size: d.getUint32(i + 24, true), at: d.getUint32(i + 42, true) })
    i += 46 + n + x + c
  }
  return out
}
async function unzip(file: Blob, e: Entry): Promise<Uint8Array | null> {
  const head = new DataView((await bytesOf(file, e.at, e.at + 30)).buffer)
  if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) return null
  const from = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true)
  const raw = file.slice(from, from + e.packed)
  if (e.method === 0) return new Uint8Array(await raw.arrayBuffer())
  if (e.method !== 8) return null
  try { return new Uint8Array(await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) } catch { return null }
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'text/xml')
/** By the name alone: every EPUB writes its prefixes a little differently. */
const all = (d: Document | Element, name: string) => [...d.getElementsByTagName('*')].filter((e) => (e.localName || e.nodeName).toLowerCase().replace(/^.*:/, '') === name)
const folder = (p: string) => p.slice(0, p.lastIndexOf('/') + 1)
function join(base: string, href: string): string {
  let s = href.replace(/#.*$/, '')
  try { s = decodeURIComponent(s) } catch { /* as it is */ }
  const out: string[] = []
  for (const part of (s.startsWith('/') ? s.slice(1) : base + s).split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part) }
  return out.join('/')
}
const PICTURE = /\.(jpe?g|png|webp|gif)$/i
const typeOf = (name: string) => (/png$/i.test(name) ? 'image/png' : /webp$/i.test(name) ? 'image/webp' : /gif$/i.test(name) ? 'image/gif' : 'image/jpeg')

/** Words of a page: what is left without its head, its scripts and its tags. Chinese and Japanese have no spaces, so there two signs count as a word. */
export function wordsIn(html: string): number {
  const s = html.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(p|div|br|h\d|li|td|tr|section|blockquote)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ')
  const east = s.match(/[\u3040-\u30ff\u3400-\u9fff]/g)?.length ?? 0
  return (s.replace(/[\u3040-\u30ff\u3400-\u9fff]/g, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0) + Math.round(east / 2)
}

/** Where each sentence ends. "Mrs." and an initial don't end one. */
export const sentenceEnds = (t: string) => [...t.matchAll(/(?<!(?:^|[^\p{L}])(?:Mrs?|Ms|Messrs|Dr|St|Prof|Rev|Capt|Col|Gen|Lt|No|vs|dl|dna|\p{Lu}))[.!?…]+[”"’»)]*(?=\s|$)/gu)].map((m) => m.index + m[0].length)
/** What stands before a book begins, in the languages on this shelf. */
const FRONT = /^\W*(front ?matter|cover|half ?title|title|copyright|(table of )?contents|dedicat|epigraph|also by|by the same|about|acknowledg|praise|imprint|colophon|foreword|preface|introduc|translator|editor|publisher|a? ?note|chronology|timeline|maps?\b|list of|series|newsletter|(the )?project gutenberg|cuprins|coperta|prefa|cuv[âa]nt|not[ăa]\b|dedica)/i
/** The first paragraphs of one of its files, without the headings over them. */
export function beginningIn(html: string): string {
  const body = html.replace(/<head[\s\S]*?<\/head>/i, ' ').replace(/<(script|style|svg|h[1-6]|sup)\b[\s\S]*?<\/\1>/gi, ' ').replace(/\s+/g, ' ')
  const all = (body.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? body.match(/<div\b[^>]*>(?:(?!<div)[\s\S])*?<\/div>/gi) ?? []).map((p) => plainText(p).trim()).filter(Boolean)
  // A number, a chapter's name or a date set as a paragraph is still a heading.
  const from = all.findIndex((p) => p.split(/\s+/).length >= 12 || (p.split(/\s+/).length >= 3 && /[.!?…]["”’»]?$/.test(p) && p !== p.toUpperCase()))
  if (from < 0) return ''
  let out = ''
  for (const p of all.slice(from)) { if (out.length >= 380) break; out += (out ? '\n' : '') + p }
  if (out.length <= 760) return out
  const cut = out.slice(0, 760)
  const end = sentenceEnds(cut).at(-1) ?? 0
  return end > 250 ? cut.slice(0, end) : `${cut.replace(/\s+\S*$/, '')} …`
}

export async function readFile(file: Blob, format: string): Promise<FromFile | null> {
  const zip = await zipOf(file)
  if (!zip) return null
  if (format === 'Comic') return comic(file, zip)
  const read = async (name: string) => { const e = zip.get(name); const b = e && await unzip(file, e); return b ? new TextDecoder().decode(b) : '' }
  const container = await read('META-INF/container.xml')
  const opfAt = /full-path\s*=\s*["']([^"']+)["']/.exec(container)?.[1] ?? [...zip.keys()].find((n) => /\.opf$/i.test(n))
  if (!opfAt || !zip.has(opfAt)) return null
  const opf = parse(await read(opfAt))
  const base = folder(opfAt)
  const said = (name: string) => all(opf, name).map((e) => (e.textContent ?? '').trim()).filter(Boolean)
  const meta = (name: string) => all(opf, 'meta').find((m) => m.getAttribute('name') === name)?.getAttribute('content') ?? ''
  const items = new Map(all(opf, 'item').map((i) => [i.getAttribute('id') ?? '', { at: join(base, i.getAttribute('href') ?? ''), type: i.getAttribute('media-type') ?? '', props: i.getAttribute('properties') ?? '' }]))
  const spine = all(opf, 'itemref').map((r) => items.get(r.getAttribute('idref') ?? '')?.at ?? '').filter((at) => zip.has(at))

  const counts: number[] = []
  let pictures = 0
  // A few files at a time: over a cable the waiting is most of it, and a whole book at once is a lot to hold.
  for (let i = 0; i < spine.length; i += 8) for (const html of await Promise.all(spine.slice(i, i + 8).map(read))) { counts.push(wordsIn(html)); if (/<(img|image)\b/i.test(html)) pictures += 1 }
  const words = counts.reduce((a, b) => a + b, 0)
  // Manga is often an EPUB of pictures: a page a file, and next to no words.
  const drawn = spine.length >= 8 && pictures >= spine.length * 0.7 && words < spine.length * 40
  // Where a file begins, as a part of the whole. Pictures have no words, so there every file is one page.
  const weight = drawn || !words ? counts.map(() => 1) : counts
  const total = weight.reduce((a, b) => a + b, 0) || 1
  let before = 0
  const start = new Map(spine.map((at, i): [string, number] => { const s = before / total; before += weight[i]; return [at, s] }))

  const nav = [...items.values()].find((i) => /\bnav\b/.test(i.props))
  const ncx = items.get(all(opf, 'spine')[0]?.getAttribute('toc') ?? '') ?? [...items.values()].find((i) => /dtbncx/.test(i.type))
  const toc = (nav && lines(parse(await read(nav.at)), nav.at, true)) || []
  const listed = toc.length ? toc : ncx ? lines(parse(await read(ncx.at)), ncx.at, false) : []
  const chapters: Chapter[] = []
  for (const { title, file: at } of listed) {
    const s = start.get(at)
    // Several lines of the contents can lead into one file: the first names it.
    if (s !== undefined && !chapters.some((c) => c.file === at)) chapters.push({ title, at: Math.round(s * 1e4) / 1e4, file: at })
  }
  chapters.sort((a, b) => a.at - b.at)
  let begins = ''
  if (!drawn && words) {
    const first = chapters.find((c) => !FRONT.test(c.title))?.file
    const at = Math.max(0, first ? spine.indexOf(first) : counts.findIndex((n) => n >= 150))
    for (const file_ of spine.slice(at, at + 6)) { const t = beginningIn(await read(file_)); if (t.split(/\s+/).length >= 25 && openingIn(t, said('creator').join(', '))) { begins = t; break } }
  }
  const cover = [...items.values()].find((i) => /cover-image/.test(i.props))?.at ?? items.get(meta('cover'))?.at ?? all(opf, 'reference').filter((r) => /cover/i.test(r.getAttribute('type') ?? '')).map((r) => join(base, r.getAttribute('href') ?? ''))[0] ?? [...zip.keys()].find((n) => /cover[^/]*$/i.test(n) && PICTURE.test(n))
  const isbn = said('identifier').map((s) => s.replace(/[^\dXx]/g, '')).find((s) => /^97[89]\d{10}$/.test(s))
  return {
    subjects: said('subject'), year: yearIn(said('date')[0] ?? ''), language: said('language')[0], isbn, chapters, starts: [...start].map(([f, s]) => [f, Math.round(s * 1e4) / 1e4]),
    series: meta('calibre:series') || undefined, seriesNo: Number(meta('calibre:series_index')) || undefined,
    begins: begins || undefined,
    ...(drawn ? { pages: spine.length } : { words: words || undefined }),
    cover: await picture(file, zip, cover, read),
  }
}
/** A cover may be named by its page rather than by its picture. */
async function picture(file: Blob, zip: Map<string, Entry>, at: string | undefined, read: (n: string) => Promise<string>): Promise<Blob | undefined> {
  if (!at || !zip.has(at)) return undefined
  if (!PICTURE.test(at)) {
    const src = /<(?:img|image)\b[^>]*?(?:src|href)\s*=\s*["']([^"']+)["']/i.exec(await read(at))?.[1]
    at = src ? join(folder(at), src) : ''
    if (!PICTURE.test(at)) return undefined
  }
  const e = zip.get(at)
  const b = e && e.size < 30_000_000 ? await unzip(file, e) : null
  return b?.length ? new Blob([b as BlobPart], { type: typeOf(at) }) : undefined
}
/** The table of contents: EPUB 3's `nav`, or the older `ncx`. */
function lines(d: Document, at: string, nav: boolean): { title: string; file: string }[] {
  const base = folder(at)
  if (nav) {
    const list = all(d, 'nav').find((n) => /toc/.test([...n.attributes].map((a) => a.value).join(' '))) ?? all(d, 'nav')[0]
    return list ? all(list, 'a').flatMap((a) => { const title = plainText((a.textContent ?? '').replace(/\s+/g, ' ')); const href = a.getAttribute('href'); return title && href ? [{ title, file: join(base, href) }] : [] }) : []
  }
  return all(d, 'navpoint').flatMap((p) => {
    const title = (all(p, 'text')[0]?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const src = all(p, 'content')[0]?.getAttribute('src')
    return title && src ? [{ title, file: join(base, src) }] : []
  })
}

async function comic(file: Blob, zip: Map<string, Entry>): Promise<FromFile> {
  const pages = [...zip.keys()].filter((n) => PICTURE.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const info = [...zip.keys()].find((n) => /comicinfo\.xml$/i.test(n))
  const e = info && await unzip(file, zip.get(info)!)
  const d = e ? parse(new TextDecoder().decode(e)) : null
  const one = (name: string) => (d ? (all(d, name)[0]?.textContent ?? '').trim() : '')
  const first = pages[0] && await unzip(file, zip.get(pages[0])!)
  return {
    subjects: one('genre').split(',').map((s) => s.trim()).filter(Boolean), year: yearIn(one('year')), pages: pages.length || undefined, chapters: [], series: one('series') || undefined, seriesNo: Number(one('number')) || undefined,
    cover: first?.length ? new Blob([first as BlobPart], { type: typeOf(pages[0]) }) : undefined,
  }
}
