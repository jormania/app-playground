/**
 * Books you want and don't have yet. The list you take to wherever you get books; once one of them turns up on the
 * Kobo it is ticked off by itself. Nothing is searched for or fetched.
 */
import { hash } from '../../shared/notionFiles'
import type { Book, Library, Want } from '../domain'
import { isWork, sameWork } from './openLibrary'

export const newWant = (w: Pick<Want, 'title' | 'author'> & Partial<Want>, on: string, seed: string): Want => ({ id: `w${hash([w.title, w.author, on, seed])}`, ...w, on, unsent: true })
export const openWants = (lib: Library) => lib.wants.filter((w) => !w.dropped && !w.found).sort((a, b) => b.on.localeCompare(a.on) || a.title.localeCompare(b.title))
export const foundWants = (lib: Library) => lib.wants.filter((w) => !w.dropped && w.found).sort((a, b) => b.found!.localeCompare(a.found!))
/** Do you have it already, or want it already? */
export const haveIt = (lib: Library, w: Pick<Want, 'title' | 'author'>): Book | undefined => lib.books.find((b) => !b.dropped && isWork(b, w))
export const wantIt = (lib: Library, w: Pick<Want, 'title' | 'author'>): Want | undefined => lib.wants.find((x) => !x.dropped && !x.found && sameWork(x, w))
/** Ticks off what has arrived. */
export function settle(wants: Want[], books: Book[], day: string): Want[] {
  const here = books.filter((b) => !b.gone)
  return wants.map((w) => (w.found || w.dropped || !here.some((b) => isWork(b, w)) ? w : { ...w, found: day, unsent: true as const }))
}

/**
 * A book out of what a share sheet sends (`?title=&text=&url=`): "Check out this book on Goodreads: Piranesi
 * https://…", a shop's page title, a line somebody wrote. A first guess at title and author, for you to put right.
 */
export function sharedWant(search: string): { title: string; author: string; link?: string } | null {
  const q = new URLSearchParams(search)
  const [title, text, url] = ['title', 'text', 'url'].map((k) => (q.get(k) ?? '').trim())
  const link = /^https?:\/\/\S+$/i.test(url) ? url : /https?:\/\/\S+/i.exec(text)?.[0]
  const words = (s: string) => s.replace(/https?:\/\/\S+/gi, ' ').replace(/^\s*(check (this|it) out|check out this (book|title)( on \w+)?|i('|’)m reading|look at this)\s*[:!-]?\s*/i, '').replace(/\s*[|–—-]\s*(goodreads|amazon[\w.]*|open library|storygraph|wikipedia|librarything|google books|elefant\.ro|c[ăa]rture[șs]ti|libris\.ro).*$/i, '').replace(/\s+/g, ' ').trim()
  const line = (words(text) || words(title)).replace(/^["“”']+|["“”']+$/g, '').slice(0, 200)
  if (!line && !link) return null
  const m = /^(.{2,}?)\s+(?:by|de)\s+(\p{Lu}[^,:;]{2,60})$/u.exec(line)
  return { title: (m ? m[1] : line).replace(/["“”]+/g, '').trim(), author: m ? m[2].trim() : '', ...(link ? { link: link.slice(0, 1000) } : {}) }
}
/** What a button wrote beside a book you added. The pencil is only for words of your own. */
export const inYourWords = (why: string) => !/^(By an author you enjoyed|It[’']s like |Won the )/.test(why)
export const wantsAsText = (ws: Want[]) => ws.map((w) => `${w.title}${w.author ? `, ${w.author}` : ''}${w.why ? ` (${w.why})` : ''}`).join('\n')
