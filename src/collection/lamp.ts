import { useSyncExternalStore } from 'react'
import type { Light } from '../shared/coverLight'

/** The lamp: the one cover the room is lit by just now. None, and it is as the palette has it. */
let lamp: Light | null = null
const watchers = new Set<() => void>()
export const useLamp = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f) } }, () => lamp, () => lamp)
export const asVars = (l: Light | null) => (l ? { '--h': l.h.toFixed(1), '--c': l.c.toFixed(3), '--h2': l.h2.toFixed(1), '--c2': l.c2.toFixed(3) } : {}) as Record<string, string>
export function light(l: Light | null) {
  if (l === lamp || (l && lamp && l.h === lamp.h && l.c === lamp.c && l.h2 === lamp.h2 && l.c2 === lamp.c2)) return
  lamp = l
  // On the page itself: a dialog is drawn outside the app's own root.
  const [on, vars] = [document.documentElement.style, asVars(l)]
  for (const k of ['--h', '--c', '--h2', '--c2']) if (vars[k]) on.setProperty(k, vars[k]); else on.removeProperty(k)
  watchers.forEach((f) => f())
}
