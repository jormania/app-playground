import { light } from '../../collection/lamp'
import { coverLights } from '../../shared/coverLights'
import { lightOfInks, type Light } from '../../shared/coverLight'
import { clothOf } from '../components/jacket'
import type { Book } from '../domain'

const drawn = new Map<string, Light>()
/** The colour of a book's spine: its cover's, or that of the jacket the app draws until there is one. */
export const { useLights, lightOf, seen, lightUp } = coverLights<Pick<Book, 'id' | 'author' | 'title' | 'hasCover'>>({
  drawn: (b) => {
    const key = `${b.author}\n${b.title}`
    if (!drawn.has(key)) { const { cloth, ink } = clothOf(b.author, b.title); drawn.set(key, lightOfInks(cloth, ink)) }
    return drawn.get(key)!
  },
})

/**
 * The room in the light of this book. The red of the pencil means your hand (palette.css), so a red cover lights the room in
 * rose or in amber, whichever is nearer, as an orange one does in Liner Notes.
 */
export const notPencil = (h: number) => { const from = (h + 360 - 345) % 360; return from > 0 && from < 65 ? (from < 32 ? 345 : 50) : h }
export const lightBy = (b: Pick<Book, 'id' | 'author' | 'title' | 'hasCover'> | undefined) => { const l = b && lightOf(b); light(l ? { ...l, h: notPencil(l.h), h2: notPencil(l.h2) } : null) }
