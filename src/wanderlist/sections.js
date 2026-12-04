// Pure helpers that turn an entry's flat fields into the detail view's sections
// (EntryView.jsx). Nothing here changes what is stored: Notion keeps one Description and
// one Place text, exactly as Radar-B, Claude and the editor write them.

// Radar-B appends its provenance to the Description as a last paragraph —
// "📡 Via Radar-B — menționat de Radio București FM." (src/radar-b/wanderlist.js,
// withProvenance). The view shows it as its own Source section instead of the tail of
// the body. Returns { body, source }, source = { via, detail } or null.
const SOURCE_RE = /(?:^|\n)[ \t]*📡[ \t]*Via[ \t]+([^—\n]+?)[ \t]*—[ \t]*([^\n]+?)[ \t]*\.?[ \t]*$/u

export function splitSource(description) {
  const text = typeof description === 'string' ? description.replace(/\s+$/, '') : ''
  const m = SOURCE_RE.exec(text)
  if (!m) return { body: text, source: null }
  return { body: text.slice(0, m.index).replace(/\s+$/, ''), source: { via: m[1].trim(), detail: m[2].trim() } }
}

// Blank-line-separated paragraphs; single line breaks stay inside a paragraph.
export function paragraphs(body) {
  return (body || '').split(/\n[ \t]*\n+/).map(p => p.trim()).filter(Boolean)
}

// "Institutul Cervantes București, Bd. Regina Elisabeta 38, sector 5, București" →
// { name: 'Institutul Cervantes București', address: 'Bd. Regina Elisabeta 38, sector 5, București' }.
// A place typed without a comma is all name. A first part that is itself a street
// ("Strada Lipscani 5, București") isn't a venue name, so the whole text stays the address.
const STREETISH = /^(str(ada)?|bd|b-?dul|bulevardul|calea|șos(eaua)?|sos(eaua)?|piața|splaiul|aleea|intrarea)\b\.?/iu

export function splitPlace(place) {
  const text = typeof place === 'string' ? place.trim() : ''
  if (!text) return null
  const i = text.indexOf(',')
  if (i < 0) return { name: text, address: '' }
  const first = text.slice(0, i).trim()
  if (STREETISH.test(first) || /^\d/.test(first)) return { name: '', address: text }
  return { name: first, address: text.slice(i + 1).trim() }
}
