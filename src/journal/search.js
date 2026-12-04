// Pure search over entries. Scope chooses which fields to look in; the query is
// tokenised on whitespace and every token must match somewhere in scope (AND),
// case- and diacritic-insensitively ("sosea" finds "Șosea"; src/shared/text, the same
// folding Wanderlist's search uses). Empty query returns everything.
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

export function filterEntries(entries, query, scope = 'all') {
  const tokens = foldText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return entries || []
  return (entries || []).filter(e => {
    const hay = haystack(e, scope)
    return tokens.every(t => hay.includes(t))
  })
}
