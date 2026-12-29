import { foldText } from '../../shared/text'
import { CATEGORIES, VARIOUS, type Category } from '../domain'

/** For "is this the same album": no accents, case, punctuation, or "(Original Soundtrack)" and its like. */
export function sameKey(...parts: string[]): string {
  return parts.map((p) => foldText(p)
    .replace(/[([]([^()[\]]*\b(soundtrack|score)|(music|songs) (from|inspired)[^()[\]]*|ost|deluxe( edition)?|remaster(ed)?( \d{4})?|\d{4} remaster(ed)?|expanded( edition)?|bonus tracks?( version)?)[)\]]/g, '')
    .replace(/^the /, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '')).join('|')
}

export const isCategory = (s: string): s is Category => (CATEGORIES as readonly string[]).includes(s)

/**
 * What the folders say, which is how the player is kept: Album/Artist/Year - Title, for soundtracks
 * OST/Year - Title or OST/Show/Year - Title, and for compilations VA/Year - Title or VA/Series/Year - Title,
 * whose artist is Various Artists unless a series folder names it. A folder without a year is its own title.
 */
export function fromFolder(folder: string): { category: Category | null; artist: string; title: string; year: string } {
  const parts = folder.split('/').filter(Boolean)
  const category = isCategory(parts[0] ?? '') ? (parts[0] as Category) : null
  const rest = category ? parts.slice(1) : parts
  const last = rest.at(-1) ?? ''
  const m = /^(\d{4})(?:-\d\d)*\s*-\s*(.+)$/.exec(last)
  return { category, year: m?.[1] ?? '', title: (m?.[2] ?? last).trim(), artist: rest.length > 1 ? rest.at(-2)! : category === 'VA' ? VARIOUS : '' }
}

/** "03 - Name" without its number, for a file whose title tag is empty. */
export const titleFromFile = (file: string) => file.split('/').at(-1)!.replace(/\.[^.]+$/, '').replace(/^\s*(\d+[-.])?\d+\s*[-._ ]\s*/, '').trim()
export const numberFromFile = (file: string) => { const m = /^(?:\d+-)?(\d{1,3})\b/.exec(file.split('/').at(-1)!.trim()); return m ? Number(m[1]) : null }
/**
 * Characters nobody typed. Chrome leaves a file with one in its name out of a folder it was given to read, and
 * says nothing (its folder input lists it). They come from tags written in another alphabet and read in ours:
 * a Japanese "…" becomes an invisible U+0081 and a "c". The two joiners are real letters' and are let through.
 */
export const hidesFile = (path: string) => /(?![\u200c\u200d])[\p{Cc}\p{Cf}]/u.test(path)
/** The same damage in a tag, where only what can't be meant counts. */
export const broken = (s: string | undefined) => /(?!\s)[\p{Cc}\ufffd]/u.test(s ?? '')
export const DISC = /^(?:cd|dis[ck])[ _-]*(\d+)\b/i
