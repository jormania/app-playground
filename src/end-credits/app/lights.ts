import { light } from '../../collection/lamp'
import { lightOfInks, type Light } from '../../shared/coverLight'
import { coverLights } from '../../shared/coverLights'
import { inksOf } from '../components/inks'
import type { Title } from '../domain'

/** The yellow of a subtitle means that something is missing (palette.css), so a yellow poster lights the room in amber or in green, whichever is nearer. */
export const notYellow = (h: number) => (h > 74 && h < 122 ? (h < 98 ? 66 : 130) : h)
const drawn = new Map<string, Light>()
const all = coverLights<{ id: string; hasCover: boolean; title: string }>({
  lean: notYellow,
  drawn: ({ title }) => { if (!drawn.has(title)) { const { paper, spot } = inksOf(title); drawn.set(title, lightOfInks(paper, spot, notYellow)) } return drawn.get(title)! },
})
export const { useLights, seen, lightUp } = all
/** The colours of a title: its poster's, or those of the one the app draws until there is one. */
export const lightOf = (t: Pick<Title, 'id' | 'title' | 'poster'>) => all.lightOf({ id: t.id, title: t.title, hasCover: !!t.poster })
export const lightBy = (t: Pick<Title, 'id' | 'title' | 'poster'> | undefined) => light(t ? lightOf(t) : null)
/** For a bar or a small light in a title's own colour. */
export const colourOf = (t: Pick<Title, 'id' | 'title' | 'poster'>) => { const l = lightOf(t); return `oklch(var(--bar-l) ${l.c.toFixed(3)} ${l.h.toFixed(0)})` }
