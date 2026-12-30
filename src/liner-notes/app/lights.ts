import { coverLights } from '../../shared/coverLights'
import type { Album } from '../domain'
import { lightOfInks, notOrange, type Light } from '../lib/light'
import { inksOf } from '../components/drawn'

const drawn = new Map<string, Light>()
export const { useLights, lightOf, seen, lightUp } = coverLights<Pick<Album, 'id' | 'artist' | 'title' | 'hasCover'>>({
  lean: notOrange,
  // Until its picture is here (on a phone, until you first come by), the sleeve drawn for it lends its light.
  drawn: (a) => {
    const key = `${a.artist}\n${a.title}`
    if (!drawn.has(key)) { const { paper, spot } = inksOf(a.artist, a.title); drawn.set(key, lightOfInks(paper, spot)) }
    return drawn.get(key)!
  },
})

export { light } from '../../collection/lamp'
