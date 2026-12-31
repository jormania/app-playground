/** Where you are in a book, and what you marked in it last, for "Where you are" on Reading. */
import type { Book, Note } from '../domain'

const NUMBERS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const NUMBERED = new RegExp(`^(?:(?:chapter|capitolul)\\s+(\\d{1,3}|[a-z]+(?:-[a-z]+)?)|(\\d{1,2})(?=\\s*[.:)])|(${NUMBERS.join('|').toUpperCase()})(?=[\\s.:]))[\\s.:)–—-]*(.*)$`, 'i')
/** "TEN Social Relations: On Dealing with Other People" is chapter ten, Social Relations. A title that only begins with a number, as "One Hundred Days" does, stays as it is. */
export function chapterWords(title: string): string {
  const m = NUMBERED.exec(title.trim())
  // A bare number word counts only in capitals, set apart from the name after it.
  if (!m || (m[3] && (m[3] !== m[3].toUpperCase() || (!!m[4] && m[4] === m[4].toUpperCase())))) return title.trim()
  const n = (m[1] ?? m[2] ?? m[3]).toLowerCase()
  const name = m[4].split(/:\s/)[0].trim()
  return `chapter ${n}${name ? `, ${name}` : ''}`
}
/**
 * The chapter you're in. Where the Kobo doesn't say, the one your percentage falls in: that is a rounded number, so it is
 * "around" there.
 */
export function chapterOf(b: Pick<Book, 'chapter' | 'chapters' | 'percent'>): string | undefined {
  if (b.chapter) return b.chapter
  const c = b.percent > 0 ? [...(b.chapters ?? [])].sort((x, y) => x.at - y.at).filter((x) => x.title && x.at <= b.percent / 100).at(-1) : undefined
  return c && `Around ${chapterWords(c.title)}`
}
/** The last ones you marked, oldest first. By the day, since the place isn't always known; within a day by the place, where all of them have one. */
export function lastMarked(notes: Note[], n: number): Note[] {
  const placed = new Set(notes.filter((x) => notes.every((y) => y.on !== x.on || y.at !== undefined)).map((x) => x.on))
  return notes.filter((x) => x.text).sort((a, b) => a.on.localeCompare(b.on) || (placed.has(a.on) ? a.at! - b.at! : 0)).slice(-n)
}
