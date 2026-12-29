import { useSyncExternalStore } from 'react'
import { coverLights } from '../../shared/coverLights'
import type { Album } from '../domain'
import { DARKNESS, lightOfInks, notOrange, type Light } from '../lib/light'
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

/* ── the lamp: the one record the room is lit by just now ─────────────────── */
let lamp: Light = DARKNESS
const watchers = new Set<() => void>()
export const useLamp = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f) } }, () => lamp, () => lamp)
export const asVars = (l: Light) => ({ '--h': l.h.toFixed(1), '--c': l.c.toFixed(3), '--h2': l.h2.toFixed(1), '--c2': l.c2.toFixed(3) }) as Record<string, string>
export function light(l: Light) {
  if (l === lamp || (l.h === lamp.h && l.c === lamp.c && l.h2 === lamp.h2 && l.c2 === lamp.c2)) return
  lamp = l
  // On the page itself: a dialog is drawn outside the app's own root.
  for (const [k, v] of Object.entries(asVars(l))) document.documentElement.style.setProperty(k, v)
  watchers.forEach((f) => f())
}
