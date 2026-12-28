import { foldText } from '../../shared/text'
import { CATEGORIES, type Category } from '../domain'

/** For "is this the same album": no accents, case, punctuation, or "(Original Soundtrack)" and its like. */
export function sameKey(...parts: string[]): string {
  return parts.map((p) => foldText(p)
    .replace(/[([](original (motion picture |game |television )?(soundtrack|score)|ost|deluxe( edition)?|remaster(ed)?( \d{4})?|\d{4} remaster(ed)?|expanded( edition)?|bonus tracks?( version)?)[)\]]/g, '')
    .replace(/^the /, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '')).join('|')
}

export const isCategory = (s: string): s is Category => (CATEGORIES as readonly string[]).includes(s)

/**
 * What the folders say, which is how the player is kept: Album/Artist/Year - Title, and for soundtracks
 * OST/Year - Title or OST/Show/Year - Title. A folder without a year is its own title.
 */
export function fromFolder(folder: string): { category: Category | null; artist: string; title: string; year: string } {
  const parts = folder.split('/').filter(Boolean)
  const category = isCategory(parts[0] ?? '') ? (parts[0] as Category) : null
  const rest = category ? parts.slice(1) : parts
  const last = rest.at(-1) ?? ''
  const m = /^(\d{4})(?:-\d\d)*\s*-\s*(.+)$/.exec(last)
  return { category, year: m?.[1] ?? '', title: (m?.[2] ?? last).trim(), artist: rest.length > 1 ? rest.at(-2)! : '' }
}

/** "03 - Name" without its number, for a file whose title tag is empty. */
export const titleFromFile = (file: string) => file.split('/').at(-1)!.replace(/\.[^.]+$/, '').replace(/^\s*(\d+[-.])?\d+\s*[-._ ]\s*/, '').trim()
export const numberFromFile = (file: string) => { const m = /^(?:\d+-)?(\d{1,3})\b/.exec(file.split('/').at(-1)!.trim()); return m ? Number(m[1]) : null }
export const DISC = /^(?:cd|dis[ck])[ _-]*(\d+)\b/i
