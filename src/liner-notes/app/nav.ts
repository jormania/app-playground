/**
 * Where you are and how Back behaves. The address is the hash; each entry of the browser's history carries
 * its place in the trail (`at`), so the app knows, after a reload too, whether there is anything of its own
 * behind it. An album opened from a link has nothing: Back then goes to the list, in place of the album.
 *
 * Where each list was scrolled to, and the filter, last as long as the tab.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export const SCREENS = ['player', 'albums', 'todo', 'settings', 'album', 'new', 'history', 'space'] as const
export type Screen = (typeof SCREENS)[number]
export interface Route { screen: Screen; id: string }
export const parse = (hash: string): Route => {
  const [, s = '', id = ''] = hash.replace(/^#/, '').split('/')
  let read = id
  try { read = decodeURIComponent(id) } catch { /* a half-copied link: as it is */ }
  return { screen: (SCREENS as readonly string[]).includes(s) ? (s as Screen) : 'player', id: read }
}
export const albumHash = (id: string) => `#/album/${encodeURIComponent(id)}`

const VISIT = 'liner-notes:visit'
type Visit = { places?: Record<string, number>; [k: string]: unknown }
const visit = (): Visit => { try { const v = JSON.parse(sessionStorage.getItem(VISIT) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
export const recall = (key: string): unknown => visit()[key]
export const keepFor = (key: string, value: unknown) => { try { sessionStorage.setItem(VISIT, JSON.stringify({ ...visit(), [key]: value })) } catch { /* private window: it lasts as long as the page */ } }

const placeOf = (r: Route) => (r.screen === 'album' ? '' : r.screen)
const trail = (): number | undefined => (history.state as { at?: number } | null)?.at
const mark = (at: number, hash?: string) => history.replaceState({ ...(history.state ?? {}), at }, '', hash)

export function useRoute() {
  const [route, setRoute] = useState(() => parse(location.hash))
  const here = useRef(route)
  const at = useRef(0)
  const places = useRef<Record<string, number>>({ ...visit().places })
  /** Set by a link that means the top of the page, whatever was left there. */
  const fresh = useRef(false)
  /** The album to have in view on a list that is come back to. */
  const last = useRef<string | null>(null)

  const arrive = useCallback((next: Route) => { if (next.screen === 'album') last.current = next.id; setRoute(next) }, [])
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    at.current = trail() ?? 0
    mark(at.current)
    const on = () => {
      const t = trail()
      if (t === undefined) mark((at.current += 1)); else at.current = t
      arrive(parse(location.hash))
    }
    // A step back between two entries with one address changes no hash.
    const popped = () => { const t = trail(); if (t !== undefined) at.current = t }
    const scrolled = () => { const k = placeOf(here.current); if (k) places.current[k] = window.scrollY }
    const leaving = () => keepFor('places', places.current)
    window.addEventListener('popstate', popped)
    window.addEventListener('hashchange', on)
    window.addEventListener('scroll', scrolled, { passive: true })
    window.addEventListener('pagehide', leaving)
    return () => { window.removeEventListener('popstate', popped); window.removeEventListener('hashchange', on); window.removeEventListener('scroll', scrolled); window.removeEventListener('pagehide', leaving) }
  }, [arrive])

  const go = useCallback((hash: string, top = false) => { fresh.current = top; if (location.hash === hash) window.scrollTo?.({ top: 0 }); location.hash = hash }, [])
  /** Another page in place of this one: stepping through albums leaves one step back to the list. */
  const swap = useCallback((hash: string) => { mark(at.current, hash); arrive(parse(hash)) }, [arrive])
  const back = useCallback((to: string) => { if (at.current > 0) history.back(); else swap(to) }, [swap])

  /** Call once the screen is drawn. */
  const settle = useCallback((r: Route) => {
    // Only now: until it is drawn, what is scrolled is the page before.
    here.current = r
    if (fresh.current) last.current = null
    const top = fresh.current ? 0 : places.current[placeOf(r)] ?? 0
    fresh.current = false
    window.scrollTo?.({ top: r.screen === 'album' ? 0 : top })
    if (r.screen !== 'albums' || !last.current) return
    document.querySelector(`[data-album="${CSS.escape(last.current)}"]`)?.scrollIntoView?.({ block: 'nearest' })
    last.current = null
  }, [])
  return { route, go, swap, back, settle }
}
/** Put a screen where it was, before it is painted, once there is something to scroll. */
export function useSettled(route: Route, ready: boolean, settle: (r: Route) => void) {
  useLayoutEffect(() => { if (ready) settle(route) }, [route, ready, settle])
}
