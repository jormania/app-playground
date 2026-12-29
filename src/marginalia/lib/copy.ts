/**
 * Notes as they are copied: the passage, what you wrote beside it, and where it stands. Twice over, since a paste takes
 * what it can: with headings and italics for a document, a mail or Notion, and as plain words for everything else.
 * The saved file is Markdown (`asMarkdown` in shelf.ts).
 */
import type { Book, Library, Note } from '../domain'
import { inBookOrder } from './shelf'

const place = (n: Note) => [n.chapter, n.at !== undefined && `${Math.round(n.at * 100)}%`].filter(Boolean).join(', ')
const named = (b: Book | undefined) => (b ? [b.title, b.author].filter(Boolean).join(', ') : 'A book no longer here')
/** Your own words are named, so that nobody takes them for the author's. */
const parts = (n: Note) => ({ text: n.text, own: [n.said && (n.text ? `My note: ${n.said}` : n.said), n.later && `Added later: ${n.later}`].filter((x): x is string => !!x) })
const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>')

export interface Copied { plain: string; html: string }
const body = (n: Note, from: string): Copied => {
  const { text, own } = parts(n)
  return {
    plain: [text, ...own, from].filter(Boolean).join('\n\n'),
    html: [text && `<blockquote>${safe(text)}</blockquote>`, ...own.map((o) => `<p><em>${safe(o)}</em></p>`), from && `<p>${safe(from)}</p>`].filter(Boolean).join(''),
  }
}
export function oneNote(n: Note, b: Book | undefined): Copied {
  const at = place(n)
  return body(n, `${named(b)}${at ? ` (${at})` : ''}`)
}
export function manyNotes(lib: Library, notes: Note[]): Copied {
  const by = new Map<string, Note[]>()
  for (const n of notes) by.set(n.book, [...(by.get(n.book) ?? []), n])
  const books = [...by].map(([id, ns]) => {
    const name = named(lib.books.find((b) => b.id === id))
    const all = inBookOrder(ns).map((n) => { const at = place(n); return body(n, at && `(${at})`) })
    return { plain: [name, ...all.map((x) => x.plain)].join('\n\n'), html: `<h2>${safe(name)}</h2>${all.map((x) => x.html).join('')}` }
  })
  return { plain: books.map((x) => x.plain).join('\n\n\n'), html: books.map((x) => x.html).join('') }
}

/**
 * Silva opened with the passage in its field, to look at and keep: nothing is written there from here. Silva reads
 * `text` and `title` (its lib/sharedIntake.ts). A passage too long for an address isn't offered; it can be copied.
 */
export function toSilva(n: Note, b: Book | undefined): string | null {
  const text = n.text || n.said
  const url = `/silva-react.html?${new URLSearchParams({ text, ...(b ? { title: `${b.title}${b.author ? `, ${b.author}` : ''}` } : {}) })}`
  return text && url.length < 6000 ? url : null
}
