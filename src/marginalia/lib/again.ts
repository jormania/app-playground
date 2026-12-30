/** Old passages to read again, one at a time. */
import type { Note } from '../domain'
import { passageOf } from './shelf'

const mixed = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return Math.imul(h, 2654435761) >>> 0 }
/** The day's passage, and with `turn` the ones after it. All of them come by before one comes back. */
export function another(notes: Note[], day: string, turn: number): Note | null {
  const first = passageOf(notes, day)
  if (!first || !turn) return first
  const rest = notes.filter((n) => n.id !== first.id && passageOf([n], day)).map((n) => ({ n, h: mixed(`${day}${n.id}`) })).sort((a, b) => a.h - b.h || a.n.id.localeCompare(b.n.id))
  return [first, ...rest.map((x) => x.n)][turn % (rest.length + 1)]
}
