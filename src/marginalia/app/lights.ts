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
