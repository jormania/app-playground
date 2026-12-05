/**
 * The forest as a library you can browse — pure functions only, so every
 * view that narrows, orders or explains a set of things does it the same
 * way and the rules are tested once.
 *
 * Why this exists at all, against SILVA.md's "a filterable index is a
 * library move": the live collection turned out to be overwhelmingly links
 * with a note (ten of eleven kept things when this was written), and a
 * collection of links that can only be scrolled one plate at a time, newest
 * first, is one you stop opening. Browsing is a means here, not the point —
 * the walk, the neighbourhood and the provocations are still where Silva
 * does its real work — but you cannot rediscover what you cannot find your
 * way back to. Nothing in this file ranks a thing by worth: orderings are by
 * date, by title or by how long since *you* looked, and filters are facts
 * about the thing (its kind, its site, a tag you gave it).
 */

import type { Thing, ThingKind } from './notion'
import type { Source } from './sources'
import type { LinkPreview } from './linkPreviewCache'
import type { SeenMap } from './seen'
import { effectiveLink, isBareUrl } from './kindInference'
import { comparableUrl } from './linkUrl'
import { queryTerms } from './search'

// ── Kinds, grouped for browsing ────────────────────────────────────────────

/**
 * Eight kinds are too many chips for a phone and too fine a distinction for
 * browsing. These groups are presentation only — the stored Kind is
 * untouched. `Mine` deliberately sits inside "Notes" beside Observation and
 * Fragment rather than getting a group of its own: SILVA.md forbids any
 * feature that surfaces or segregates your own writing.
 */
export type KindGroup = 'all' | 'links' | 'passages' | 'notes' | 'questions' | 'images'

export const KIND_GROUPS: { value: KindGroup; label: string }[] = [
  { value: 'all', label: 'Everything' },
  { value: 'links', label: 'Links' },
  { value: 'passages', label: 'Passages' },
  { value: 'notes', label: 'Notes' },
  { value: 'questions', label: 'Questions' },
  { value: 'images', label: 'Images' },
]

const GROUP_OF_KIND: Record<ThingKind, Exclude<KindGroup, 'all'>> = {
  Link: 'links',
  Passage: 'passages',
  Dialogue: 'passages',
  Observation: 'notes',
  Fragment: 'notes',
  Mine: 'notes',
  Question: 'questions',
  Image: 'images',
}

/** A thing's link, wherever it is kept (the `Link` field, or a body that is
 *  nothing but a URL). */
export function linkOf(thing: Pick<Thing, 'body' | 'link'>): string | null {
  return effectiveLink(thing.body, thing.link)
}

/**
 * Which browsing group a thing falls in. A thing with no Kind but a link is
 * a link — that is how a share or a paste arrives, and in the live forest
 * the one kept row without a Kind is exactly that. A Passage that carries a
 * link (a cutting) stays a passage: its words are its own.
 */
export function kindGroupOf(thing: Pick<Thing, 'kind' | 'body' | 'link' | 'image'>): Exclude<KindGroup, 'all'> {
  if (thing.kind) return GROUP_OF_KIND[thing.kind]
  if (linkOf(thing)) return 'links'
  if (thing.image) return 'images'
  if (/\?\s*$/.test(thing.body.trim())) return 'questions'
  return 'notes'
}

export function isLinkThing(thing: Pick<Thing, 'kind' | 'body' | 'link' | 'image'>): boolean {
  return kindGroupOf(thing) === 'links'
}

// ── Domains ────────────────────────────────────────────────────────────────

/** Link shorteners and share wrappers. Their host names a redirect service,
 *  not where the piece lives; once a preview has followed the redirect, the
 *  real site is used instead (`domainOf`). */
const SHORTENERS = new Set([
  'share.google', 'goo.gl', 't.co', 'bit.ly', 'buff.ly', 'ow.ly', 'tinyurl.com',
  'lnkd.in', 'trib.al', 'dlvr.it', 'is.gd', 'rebrand.ly', 'apple.news', 'flip.it',
])

/** `www.nesslabs.com` → `nesslabs.com`. Null for anything that does not parse. */
export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase() || null
  } catch {
    return null
  }
}

export function isShortener(host: string | null): boolean {
  return Boolean(host && SHORTENERS.has(host))
}

/**
 * The site a link belongs to, for display and for "more from this site".
 * The stored URL's host, unless it is a shortener and a cached preview knows
 * where the redirect led. Two of the ten live links were `share.google`
 * wrappers, which grouped an anime listicle and a Guardian piece on John
 * Berger under the same "site".
 */
export function domainOf(thing: Pick<Thing, 'body' | 'link'>, preview?: LinkPreview | null): string | null {
  const host = hostOf(linkOf(thing))
  if (host && isShortener(host)) {
    const resolved = hostOf(preview?.finalUrl)
    if (resolved && !isShortener(resolved)) return resolved
  }
  return host
}

// ── What a thing is called ────────────────────────────────────────────────

/**
 * The line to set as a thing's title in a list. For a link: its body when
 * the body is a headline (the usual case once Keep has filled it), otherwise
 * the page's own title, otherwise the address. For everything else the body
 * itself — callers clamp it.
 */
export function titleOf(thing: Pick<Thing, 'body' | 'link' | 'kind' | 'image' | 'handle'>, preview?: LinkPreview | null): string {
  const body = thing.body.trim()
  if (isLinkThing(thing)) {
    if (body && !isBareUrl(body)) return body
    if (preview?.title) return preview.title
    const link = linkOf(thing)
    if (link) {
      try {
        const u = new URL(link)
        return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`
      } catch {
        return link
      }
    }
  }
  if (!body && thing.image) return 'A photographed page'
  return body || thing.handle || 'Untitled'
}

// ── Filtering ──────────────────────────────────────────────────────────────

export interface LibraryContext {
  sources: Map<string, Pick<Source, 'title' | 'author'>>
  previews: Map<string, LinkPreview>
  opened: SeenMap
  seen: SeenMap
}

export interface LibraryFilter {
  query: string
  group: KindGroup
  domain: string | null
  tag: string | null
  locusId: string | null
  sourceId: string | null
  favourites: boolean
  unopened: boolean
  missingPreview: boolean
  duplicates: boolean
}

export const EMPTY_FILTER: LibraryFilter = {
  query: '',
  group: 'all',
  domain: null,
  tag: null,
  locusId: null,
  sourceId: null,
  favourites: false,
  unopened: false,
  missingPreview: false,
  duplicates: false,
}

/** True when anything beyond the kind group is narrowing the view. */
export function isNarrowed(filter: LibraryFilter): boolean {
  return Boolean(
    filter.query.trim() || filter.domain || filter.tag || filter.locusId || filter.sourceId
    || filter.favourites || filter.unopened || filter.missingPreview || filter.duplicates,
  )
}

export function previewFor(thing: Pick<Thing, 'body' | 'link'>, previews: Map<string, LinkPreview>): LinkPreview | null {
  const link = linkOf(thing)
  return link ? previews.get(link) ?? null : null
}

/** A preview with nothing a card could show: no title, no image, no
 *  description. Also true for a link that has no cached preview at all. */
export function lacksPreview(thing: Thing, previews: Map<string, LinkPreview>): boolean {
  const preview = previewFor(thing, previews)
  return !preview || (!preview.title && !preview.image && !preview.description)
}

/** Ids of things that share a page with another thing (by the same
 *  tracking-insensitive comparison the intake's duplicate remark uses). */
export function duplicateIds(things: Thing[]): Set<string> {
  const byUrl = new Map<string, string[]>()
  for (const thing of things) {
    const link = linkOf(thing)
    if (!link) continue
    const key = comparableUrl(link)
    byUrl.set(key, [...(byUrl.get(key) ?? []), thing.id])
  }
  const out = new Set<string>()
  for (const ids of byUrl.values()) if (ids.length > 1) for (const id of ids) out.add(id)
  return out
}

/** Every piece of text a thing can be found by, each named for the reason
 *  line a result shows ("in your note", "on its site"). */
export function searchFields(thing: Thing, ctx: LibraryContext): { field: MatchField; text: string }[] {
  const source = thing.sourceId ? ctx.sources.get(thing.sourceId) : undefined
  const preview = previewFor(thing, ctx.previews)
  const link = linkOf(thing)
  return [
    { field: 'words', text: `${thing.body} ${thing.handle}` },
    { field: 'note', text: thing.note },
    { field: 'tags', text: (thing.tags ?? []).join(' ') },
    { field: 'source', text: source ? `${source.title} ${source.author}` : '' },
    { field: 'place', text: thing.locator },
    { field: 'site', text: [link ?? '', domainOf(thing, preview) ?? '', preview?.siteName ?? '', preview?.finalUrl ?? ''].join(' ') },
    { field: 'page', text: preview ? `${preview.title ?? ''} ${preview.description ?? ''} ${preview.author ?? ''}` : '' },
  ]
}

export type MatchField = 'words' | 'note' | 'tags' | 'source' | 'place' | 'site' | 'page'

/** Which fields a query's terms were found in — empty when it does not match.
 *  Every term must appear somewhere (each anywhere), as in Forage. */
export function matchedFields(query: string, thing: Thing, ctx: LibraryContext): MatchField[] {
  const terms = queryTerms(query)
  if (terms.length === 0) return []
  const fields = searchFields(thing, ctx).map((f) => ({ field: f.field, text: f.text.toLowerCase() }))
  const all = fields.map((f) => f.text).join(' ')
  if (!terms.every((term) => all.includes(term))) return []
  return fields.filter((f) => terms.some((term) => f.text.includes(term))).map((f) => f.field)
}

const FIELD_PHRASE: Record<MatchField, string> = {
  words: 'its words',
  note: 'your note',
  tags: 'a tag',
  source: 'its root',
  place: 'where you found it',
  site: 'its site or address',
  page: 'the page’s own description',
}

/** "Found in your note and its site" — why a result is here, in words. */
export function matchReason(fields: MatchField[]): string {
  if (fields.length === 0) return ''
  const phrases = fields.map((f) => FIELD_PHRASE[f])
  const list = phrases.length === 1 ? phrases[0] : `${phrases.slice(0, -1).join(', ')} and ${phrases[phrases.length - 1]}`
  return `Found in ${list}`
}

export function filterThings(things: Thing[], filter: LibraryFilter, ctx: LibraryContext): Thing[] {
  const dupes = filter.duplicates ? duplicateIds(things) : null
  const tag = filter.tag?.toLowerCase() ?? null
  return things.filter((thing) => {
    if (filter.group !== 'all' && kindGroupOf(thing) !== filter.group) return false
    if (filter.sourceId && thing.sourceId !== filter.sourceId) return false
    if (filter.locusId && !thing.lociIds.includes(filter.locusId)) return false
    if (tag && !(thing.tags ?? []).some((t) => t.toLowerCase() === tag)) return false
    if (filter.favourites && !thing.favourite) return false
    if (filter.domain && domainOf(thing, previewFor(thing, ctx.previews)) !== filter.domain) return false
    if (filter.unopened && (!linkOf(thing) || ctx.opened[thing.id])) return false
    if (filter.missingPreview && (!linkOf(thing) || !lacksPreview(thing, ctx.previews))) return false
    if (dupes && !dupes.has(thing.id)) return false
    if (filter.query.trim() && matchedFields(filter.query, thing, ctx).length === 0) return false
    return true
  })
}

// ── Ordering ───────────────────────────────────────────────────────────────

export type LibrarySort = 'recent' | 'oldest' | 'unvisited' | 'title'

export const SORTS: { value: LibrarySort; label: string }[] = [
  // Short enough to read whole in a phone's sort box beside the layouts.
  { value: 'recent', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'unvisited', label: 'Least visited' },
  { value: 'title', label: 'A to Z' },
]

/** When a thing was last looked at or opened, falling back to when it was
 *  kept — the same fallback `daysSinceSeen` uses. */
function lastVisit(thing: Thing, ctx: LibraryContext): string {
  const dates = [ctx.seen[thing.id], ctx.opened[thing.id]].filter(Boolean) as string[]
  return dates.sort().pop() ?? thing.kept ?? thing.encountered ?? ''
}

export function sortThings(things: Thing[], sort: LibrarySort, ctx: LibraryContext): Thing[] {
  const keptDate = (t: Thing) => t.kept ?? t.encountered ?? ''
  const copy = [...things]
  switch (sort) {
    case 'oldest':
      return copy.sort((a, b) => keptDate(a).localeCompare(keptDate(b)))
    case 'unvisited':
      return copy.sort((a, b) => lastVisit(a, ctx).localeCompare(lastVisit(b, ctx)))
    case 'title':
      return copy.sort((a, b) => titleOf(a, previewFor(a, ctx.previews)).localeCompare(titleOf(b, previewFor(b, ctx.previews)), undefined, { sensitivity: 'base' }))
    case 'recent':
    default:
      return copy.sort((a, b) => keptDate(b).localeCompare(keptDate(a)))
  }
}

// ── Facets ─────────────────────────────────────────────────────────────────

export interface Facet {
  value: string
  label: string
  count: number
}

/** Sites in the collection, most-represented first, then alphabetical. */
export function domainFacets(things: Thing[], previews: Map<string, LinkPreview>): Facet[] {
  const counts = new Map<string, number>()
  for (const thing of things) {
    const domain = domainOf(thing, previewFor(thing, previews))
    if (domain) counts.set(domain, (counts.get(domain) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export function tagFacets(things: Thing[]): Facet[] {
  const counts = new Map<string, { label: string; count: number }>()
  for (const thing of things) {
    for (const tag of thing.tags ?? []) {
      const key = tag.toLowerCase()
      const entry = counts.get(key) ?? { label: tag, count: 0 }
      entry.count += 1
      counts.set(key, entry)
    }
  }
  return [...counts.values()]
    .map(({ label, count }) => ({ value: label, label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

// ── Highlighting ───────────────────────────────────────────────────────────

/** Splits text into plain and matched runs, for `<mark>`. Case-insensitive,
 *  longest term first so "tram stop" wins over "tram". */
export function highlightRuns(text: string, query: string): { text: string; match: boolean }[] {
  const terms = queryTerms(query).filter((t) => t.length > 1).sort((a, b) => b.length - a.length)
  if (!text || terms.length === 0) return [{ text, match: false }]
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(${escaped.join('|')})`, 'gi')
  const runs: { text: string; match: boolean }[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0
    if (at > last) runs.push({ text: text.slice(last, at), match: false })
    runs.push({ text: m[0], match: true })
    last = at + m[0].length
  }
  if (last < text.length) runs.push({ text: text.slice(last), match: false })
  return runs
}

// ── For the overview ───────────────────────────────────────────────────────

/** A deterministic 0..1 from a string — the day's choices are stable for
 *  the day, like the walk's, so reading something cannot reshuffle them. */
export function seededUnit(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

/**
 * Something from further back, for the day: chosen among the kept things
 * you have gone longest without looking at (the least-visited third, at
 * least one), with the day as the seed. Null when nothing is old enough to
 * be "further back" — under a fortnight since it was last visited.
 */
export function fromFurtherBack(kept: Thing[], ctx: LibraryContext, day: string, minDays = 14): Thing | null {
  const today = new Date(`${day}T12:00:00`)
  const old = kept.filter((t) => {
    const last = lastVisit(t, ctx)
    if (!last) return false
    return (today.getTime() - new Date(`${last.slice(0, 10)}T12:00:00`).getTime()) / 86400000 >= minDays
  })
  if (old.length === 0) return null
  const pool = sortThings(old, 'unvisited', ctx).slice(0, Math.max(1, Math.ceil(old.length / 3)))
  return pool[Math.floor(seededUnit(`further:${day}`) * pool.length)] ?? null
}

/** Sites and roots you have returned to — two or more kept things — for
 *  "recurring" on the overview. Descriptive, never a ranking of worth. */
export function recurringDomains(kept: Thing[], previews: Map<string, LinkPreview>, min = 2): Facet[] {
  return domainFacets(kept, previews).filter((f) => f.count >= min)
}

/** "11 kept — 9 links, 1 passage, 1 note" */
export function collectionSentence(kept: Thing[]): string {
  if (kept.length === 0) return 'Nothing kept yet.'
  const counts = new Map<string, number>()
  for (const thing of kept) {
    const group = kindGroupOf(thing)
    counts.set(group, (counts.get(group) ?? 0) + 1)
  }
  const nouns: Record<string, [string, string]> = {
    links: ['link', 'links'],
    passages: ['passage', 'passages'],
    notes: ['note', 'notes'],
    questions: ['question', 'questions'],
    images: ['image', 'images'],
  }
  const parts = KIND_GROUPS.filter((g) => g.value !== 'all' && counts.get(g.value))
    .map((g) => {
      const n = counts.get(g.value) ?? 0
      return `${n} ${nouns[g.value][n === 1 ? 0 : 1]}`
    })
  return `${kept.length} kept — ${parts.join(', ')}`
}

// ── Time ───────────────────────────────────────────────────────────────────

export interface TimeSection {
  /** `YYYY-MM`, or `''` when the order is not by date. */
  key: string
  /** "December 2026", or `''` for no heading. */
  label: string
  things: Thing[]
}

/**
 * The Forest's list cut into months when it is ordered by when things were
 * kept, so a scroll shows the collection's seasons as well as its items.
 * Any other order gets one section with no heading: months over a title
 * order would be noise. Things already arrive sorted; this only cuts.
 */
export function timeSections(things: Thing[], sort: LibrarySort): TimeSection[] {
  if (sort !== 'recent' && sort !== 'oldest') return [{ key: '', label: '', things }]
  const sections: TimeSection[] = []
  for (const thing of things) {
    const date = thing.kept ?? thing.encountered ?? ''
    const key = /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : 'undated'
    let last = sections[sections.length - 1]
    if (!last || last.key !== key) {
      last = { key, label: monthLabel(key), things: [] }
      sections.push(last)
    }
    last.things.push(thing)
  }
  return sections
}

function monthLabel(key: string): string {
  if (key === 'undated') return 'Undated'
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
