// Pure helpers that turn an entry's flat fields into the detail view's sections
// (EntryView.jsx). Nothing here changes what is stored: Notion keeps one Description and
// one Place text. The source-line format and the place split are shared with Radar-B
// and Marquee (src/shared/findings.js), so the writer and every reader agree.
import { splitSourceLine, splitPlace } from '../shared/findings.js'

export { splitPlace }

/** { body, source } — source = { via, detail } from the Description's last line. */
export const splitSource = splitSourceLine

// Blank-line-separated paragraphs; single line breaks stay inside a paragraph.
export function paragraphs(body) {
  return (body || '').split(/\n[ \t]*\n+/).map(p => p.trim()).filter(Boolean)
}
