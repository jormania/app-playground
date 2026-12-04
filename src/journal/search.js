// Pure search over entries. Scope chooses which fields plain words look in; the query is
// tokenised on whitespace and every token must match somewhere in scope (AND),
// case- and diacritic-insensitively ("sosea" finds "Șosea"; src/shared/text, the same
// folding Wanderlist's search uses). Empty query returns everything.
//
// A few operators narrow further, whatever the scope, so filters combine in one box:
//   #light  #"first snow"   — has that tag (exact, folded)
//   @Mara   @"the courier"  — has that person
//   "held the door"         — that exact phrase, in the title or the text
//   -rain                   — not that word anywhere
//   year:2025               — written that year
//   after:2025-03  before:2025-09-15  — a date range (a month or a year is enough)
// Tapping a tag or person chip appends its operator (App.jsx), so #light then @Mara
// reads "delights with Mara tagged light". Nothing about the stored data changes.
import { foldText } from '../shared/text'

export const SCOPES = [
  { value: 'all', label: 'all' },
  { value: 'text', label: 'text' },
  { value: 'tags', label: 'tags' },
  { value: 'people', label: 'people' },
]

function haystack(entry, scope) {
  const parts = []
  if (scope === 'all' || scope === 'text') parts.push(entry.title || '', entry.entry || '')
  if (scope === 'all' || scope === 'tags') parts.push((entry.tags || []).join(' '))
  if (scope === 'all' || scope === 'people') parts.push((entry.people || []).join(' '))
  return foldText(parts.join(' \u0001 ')) // \u0001 keeps tokens from spanning fields
}

const TOKEN = /([#@-]?)"([^"]*)"?|(\S+)/g

/** The query as filters. Unknown `key:value` words are plain words. */
export function parseQuery(query) {
  const q = { words: [], phrases: [], tags: [], people: [], not: [], year: null, after: null, before: null }
  const text = String(query || '')
  for (const m of text.matchAll(TOKEN)) {
    const quoted = m[2] !== undefined
    const prefix = quoted ? m[1] : ''
    const raw = quoted ? m[2] : m[3]
    let op = prefix
    let value = raw
    if (!quoted && /^[#@-]./.test(raw)) { op = raw[0]; value = raw.slice(1) }
    const folded = foldText(value)
    if (!folded) continue
    if (op === '#') q.tags.push(folded)
    else if (op === '@') q.people.push(folded)
    else if (op === '-') q.not.push(folded)
    else if (quoted) q.phrases.push(folded)
    else {
      const kv = /^(year|after|before):(\d{4}(?:-\d{2}(?:-\d{2})?)?)$/i.exec(value)
      if (kv) {
        const key = kv[1].toLowerCase()
        if (key === 'year') q.year = kv[2].slice(0, 4)
        else if (key === 'after') q.after = kv[2]
        else q.before = kv[2]
      } else q.words.push(...folded.split(/\s+/))
    }
  }
  return q
}

/** True when the query does anything at all. */
export function isActiveQuery(q) {
  return Boolean(q.words.length || q.phrases.length || q.tags.length || q.people.length || q.not.length || q.year || q.after || q.before)
}

// "2025" / "2025-03" / "2025-03-15" compared against a day key: after: is inclusive from
// the start of that period, before: inclusive to its end.
function onOrAfter(date, bound) { return date >= bound.padEnd(10, bound.length === 4 ? '-01-01' : '-01').slice(0, 10) }
function onOrBefore(date, bound) { return date.slice(0, bound.length) <= bound }

export function matches(entry, q, scope = 'all') {
  if (q.tags.length) {
    const tags = (entry.tags || []).map(foldText)
    if (!q.tags.every(t => tags.includes(t))) return false
  }
  if (q.people.length) {
    const people = (entry.people || []).map(foldText)
    if (!q.people.every(p => people.includes(p))) return false
  }
  const date = entry.date || ''
  if (q.year && date.slice(0, 4) !== q.year) return false
  if (q.after && !(date && onOrAfter(date, q.after))) return false
  if (q.before && !(date && onOrBefore(date, q.before))) return false
  if (q.words.length) {
    const hay = haystack(entry, scope)
    if (!q.words.every(t => hay.includes(t))) return false
  }
  if (q.phrases.length || q.not.length) {
    const text = foldText(`${entry.title || ''} \u0001 ${entry.entry || ''}`)
    if (!q.phrases.every(p => text.includes(p))) return false
    if (q.not.length) {
      const all = haystack(entry, 'all')
      if (q.not.some(n => all.includes(n))) return false
    }
  }
  return true
}

export function filterEntries(entries, query, scope = 'all') {
  const q = parseQuery(query)
  if (!isActiveQuery(q)) return entries || []
  return (entries || []).filter(e => matches(e, q, scope))
}

/** The operator a chip adds to the query: #tag / @person, quoted when it has a space. */
export function chipToken(kind, value) {
  const v = String(value || '').trim()
  const body = /\s|"/.test(v) ? `"${v.replace(/"/g, '')}"` : v
  return `${kind === 'people' || kind === 'person' ? '@' : '#'}${body}`
}

/** The query with `token` appended, unless an equivalent filter is already there. */
export function addToken(query, token) {
  const q = parseQuery(query)
  const t = parseQuery(token)
  const has = (a, b) => b.every(x => a.includes(x))
  if (has(q.tags, t.tags) && has(q.people, t.people) && (t.tags.length || t.people.length)) return query
  return `${String(query || '').trim()} ${token}`.trim()
}

// ── Result context ─────────────────────────────────────────────────────────────
// A window of the text around the first thing the query matched, split into
// [{ text, hit }] for <mark>. Folding changes no lengths for the Latin letters a
// journal uses (each accented letter loses one combining mark), but to be safe the
// offsets are mapped back through the folded string character by character.

function foldMap(text) {
  let folded = ''
  const at = [] // folded index -> original index
  for (let i = 0; i < text.length; i++) {
    const f = /\s/.test(text[i]) ? ' ' : foldText(text[i])
    for (let k = 0; k < f.length; k++) { folded += f[k]; at.push(i) }
  }
  return { folded, at }
}

export function snippet(text, query, { radius = 70 } = {}) {
  const src = String(text || '')
  const q = typeof query === 'string' ? parseQuery(query) : query
  const needles = [...q.phrases, ...q.words].filter(n => n.length > 1)
  if (!src || !needles.length) return null
  const { folded, at } = foldMap(src)
  const ranges = []
  for (const n of needles) {
    let from = 0
    for (let i = folded.indexOf(n, from); i >= 0 && ranges.length < 12; i = folded.indexOf(n, from)) {
      ranges.push([at[i], at[i + n.length - 1] + 1])
      from = i + n.length
    }
  }
  if (!ranges.length) return null
  ranges.sort((a, b) => a[0] - b[0])
  const start = Math.max(0, ranges[0][0] - radius)
  const end = Math.min(src.length, ranges[0][1] + radius * 2)
  const parts = []
  let cursor = start
  for (const [a, b] of ranges) {
    if (a < cursor || a >= end) continue
    if (a > cursor) parts.push({ text: src.slice(cursor, a), hit: false })
    parts.push({ text: src.slice(a, Math.min(b, end)), hit: true })
    cursor = Math.min(b, end)
  }
  if (cursor < end) parts.push({ text: src.slice(cursor, end), hit: false })
  if (start > 0) parts[0] = { ...parts[0], text: `…${parts[0].text.replace(/^\S*\s/, '')}` }
  if (end < src.length) parts[parts.length - 1] = { ...parts[parts.length - 1], text: `${parts[parts.length - 1].text}…` }
  return parts
}
