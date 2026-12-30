import type { Album, Category, Kind, Todo, TodoState, Trouble } from '../domain'
import { LENGTHS, missingWords, shortOnes, type AlbumCheck } from './checks'
import { wasOf } from './merge'
import { EVERY } from './shows'

export type NewTodo = Omit<Todo, 'id' | 'added' | 'doneOn' | 'result'>
/** What puts each trouble right. */
export const REMEDY: Record<Trouble, Kind> = { low: 'replace', missing: 'fill', unread: 'replace', cut: 'replace', short: 'ask', mixed: 'replace', tags: 'tags', cover: 'tags', picture: 'tags', twice: 'remove' }
/** Taking off and fixing tags need no new files, so nothing is waited for. */
export const needsFiles = (k: Kind) => k === 'add' || k === 'replace' || k === 'fill'
export const firstState = (k: Kind): TodoState => (needsFiles(k) ? 'looking' : 'ready')

export function todoAbout(a: Album, kind: Kind, detail = ''): NewTodo {
  return { kind, state: firstState(kind), artist: a.artist, title: a.title, year: a.year, category: a.category, folder: a.folder, source: '', detail, was: wasOf(a) }
}
/** An album that has left goes back where it was. Its files are on the laptop, so nothing is looked for. */
/** One to-do that answers what is wrong: the worst of it says what kind, all of it is written down. */
export function todoFor(a: Album, open: AlbumCheck[]): NewTodo {
  const worst = open.find((c) => c.state === 'bad') ?? open.find((c) => c.id !== 'short') ?? open[0]
  // Short against the published list: nothing is left to look up, only a whole copy to find.
  const proven = open.some((c) => c.id === 'short') && shortOnes(a).every((x) => x.published)
  const kind = open.some((c) => c.id === 'low' || c.id === 'cut' || c.id === 'unread') || (proven && worst.id === 'short') ? 'replace' : REMEDY[worst.id]
  return todoAbout(a, kind, open.filter((c) => REMEDY[c.id] === kind || c.state === 'bad' || c.id === 'short').map((c) => (c.id === 'short' && !proven ? `${LENGTHS}: ${c.detail}` : c.id === 'missing' ? missingWords(a) : c.detail)).join('. '))
}
/** Every album whose cover or track numbers the player trips over, as one job and not a hundred. */
export const everyCover = (n: number): NewTodo => ({ ...blank(''), kind: 'tags', state: 'ready', title: EVERY, detail: `${n} ${n === 1 ? 'album' : 'albums'}` })
export const blank = (category: Category | '' = 'Album'): NewTodo => ({ kind: 'add', state: 'looking', artist: '', title: '', year: '', category, folder: '', source: '', detail: '', was: '' })
