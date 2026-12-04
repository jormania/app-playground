// Plain-text exports, beside the HTML one (exportHtml.js). The HTML export is for
// reading; these are for keeping and moving: Markdown opens in any editor or notes app
// and survives every format change to come, JSON carries every field for a script or
// another app. Neither embeds photos (Notion's photo links expire within the hour, and
// inlining them would make a text file unreadable); each delight with a photo names it,
// and the HTML export is the one that keeps the pictures.
//
// Both are built from the entries in memory, so they work offline and cost no requests.
import { sortByDateDesc, formatHuman, todayKey } from './dates.js'

// A line that would read as Markdown syntax (a heading, a quote, a list item, a rule, a
// fence) gets a backslash in front, so the text shows exactly as written. Nothing else
// in the writing is touched.
const BLOCK = /^(\s{0,3})(#{1,6}\s|>|[-*+]\s|\d{1,9}[.)]\s|(?:[-*_]\s*){3,}$|```|~~~|=+\s*$)/
export function escapeMarkdownLine(line) {
  return BLOCK.test(line) ? line.replace(/^(\s{0,3})/, '$1\\') : line
}
const inline = (s) => String(s || '').replace(/([\\`*_[\]<>|])/g, '\\$1')

function entryMarkdown(e) {
  const out = [`## ${inline(e.title || 'untitled')}`, '', `*${formatHuman(e.date)}*`, '']
  const body = String(e.entry || '').replace(/\r\n?/g, '\n').split('\n').map(escapeMarkdownLine).join('\n').trim()
  if (body) out.push(body, '')
  const meta = []
  if ((e.people || []).length) meta.push(`People: ${e.people.map(inline).join(', ')}`)
  if ((e.tags || []).length) meta.push(`Tags: ${e.tags.map(inline).join(', ')}`)
  if (e.photo) meta.push(`Photo: ${inline(e.photo.name || 'one photo')} (kept in the HTML export)`)
  if (e.pending) meta.push('Not yet synced to Notion when exported')
  if (meta.length) out.push(meta.join('  \n'), '')
  return out.join('\n')
}

export function buildMarkdown(entries, exportedOn = new Date()) {
  const list = sortByDateDesc((entries || []).filter(e => e && e.date))
  const head = [
    '# Journal of Delights',
    '',
    `Exported ${formatHuman(todayKey(exportedOn))} · ${list.length} ${list.length === 1 ? 'delight' : 'delights'}`,
    '',
  ]
  return [...head, ...list.flatMap(e => ['---', '', entryMarkdown(e)])].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

// Every field the app reads, under plain names. `notionId` is the page id (null for a
// delight still waiting to sync); `photo` keeps the file name only, never the expiring link.
export function buildJson(entries, exportedOn = new Date()) {
  const list = sortByDateDesc((entries || []).filter(e => e && e.date))
  return JSON.stringify({
    app: 'Journal of Delights',
    format: 1,
    exportedAt: exportedOn.toISOString(),
    count: list.length,
    entries: list.map(e => ({
      date: e.date,
      title: e.title || '',
      entry: e.entry || '',
      tags: e.tags || [],
      people: e.people || [],
      wordCount: e.wordCount ?? null,
      photo: e.photo ? { name: e.photo.name || null } : null,
      notionId: e.pending || String(e.id || '').startsWith('pending-') ? null : (e.id ?? null),
      ...(e.pending ? { unsynced: true } : {}),
    })),
  }, null, 2) + '\n'
}

/** Hand a text to the browser as a download. */
export function downloadText(text, filename, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoked on the next turn: revoking in the same task can cancel the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function downloadMarkdown(entries) {
  const list = (entries || []).filter(e => e && e.date)
  downloadText(buildMarkdown(list), `journal-of-delights-${todayKey()}.md`, 'text/markdown;charset=utf-8')
  return { entries: list.length }
}

export function downloadJson(entries) {
  const list = (entries || []).filter(e => e && e.date)
  downloadText(buildJson(list), `journal-of-delights-${todayKey()}.json`, 'application/json')
  return { entries: list.length }
}
