import { useEffect } from 'react'
import type { Light } from '../../shared/coverLight'
import type { Book } from '../domain'
import { lightOf, useLights } from './lights'

/** One hue of a cover is enough here: the page is tinted, not lit. */
const asVars = (l: Light) => ({ '--h': l.h.toFixed(1), '--c': l.c.toFixed(3) }) as Record<string, string>
/** The faint colour at the head of the page: the cover's of the book in front, or paper when there is none. */
export function useTint(b: Book | undefined) {
  useLights()
  const { '--h': h, '--c': c } = b ? asVars(lightOf(b)) : { '--h': '', '--c': '' }
  useEffect(() => {
    const on = document.documentElement.style
    for (const [k, v] of [['--h', h], ['--c', c]]) if (v) on.setProperty(k, v); else on.removeProperty(k)
  }, [h, c])
}
