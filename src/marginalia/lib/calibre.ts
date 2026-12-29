import type { Book } from '../domain'
import { bareTitle } from './openLibrary'

/**
 * A link that opens Calibre with this book searched for: `calibre://search/Library_Name?q=…`, the library's name being
 * its folder's, with underscores for spaces (Calibre's manual, "The calibre:// URL scheme"). Null without a name.
 */
export function inCalibre(library: string, b: Pick<Book, 'title' | 'author'>): string | null {
  const name = library.trim().split(/[\\/]/).filter(Boolean).at(-1)?.replace(/\s+/g, '_')
  const words = (s: string) => s.replace(/["\\]+/g, ' ').trim()
  return name ? `calibre://search/${encodeURIComponent(name)}?q=${encodeURIComponent(`title:"${words(bareTitle(b.title))}"${b.author ? ` author:"${words(b.author.split(', ')[0])}"` : ''}`)}` : null
}
