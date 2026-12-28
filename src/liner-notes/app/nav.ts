/**
 * Where you are and how Back behaves. The address is the hash; each entry of the browser's history carries
 * its place in the trail (`at`), so the app knows, after a reload too, whether there is anything of its own
 * behind it. An album opened from a link has nothing: Back then goes to the list, in place of the album.
 *
 * Where each list was scrolled to, and the filter, last as long as the tab.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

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

/* ── the sleeve that goes along ─────────────────────────────────────────── */
/** The sleeve of an album on the page as it is drawn, if it can be seen. */
function sleeveOf(id: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-sleeve="${CSS.escape(id)}"]:not([data-shared])`)]
  // The largest: in the crate that is the front one, not the picture on its record.
  return all.filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }).sort((a, b) => b.clientWidth - a.clientWidth)[0] ?? null
}
/** From one page to the next with the sleeve carried over, where the browser can and motion is welcome. */
function carried(from: Route, to: Route, draw: () => void) {
  const album = to.screen === 'album' ? to.id : from.screen === 'album' ? from.id : ''
  if (typeof document.startViewTransition !== 'function' || !album || from.screen === to.screen || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(); return }
  let tagged: HTMLElement | null = null
  const tag = () => { tagged = sleeveOf(album); if (tagged) tagged.style.viewTransitionName = 'sleeve' }
  const untag = () => { if (tagged) tagged.style.viewTransitionName = '' }
  if (to.screen === 'album') tag()
  const t = document.startViewTransition(() => { untag(); flushSync(draw); if (from.screen === 'album') tag() })
  t.finished.finally(untag)
  // Overtaken by another tap: that one is drawn all the same.
  t.ready.catch(() => {})
}

const placeOf = (r: Route) => (r.screen === 'album' ? '' : r.screen)
const trail = (): number | undefined => (history.state as { at?: number } | null)?.at
const mark = (at: number, hash?: string) => history.replaceState({ ...(history.state ?? {}), at }, '', hash)

export function useRoute() {
  const [route, setRoute] = useState(() => parse(location.hash))
  const here = useRef(route)
  const shown = useRef(route)
  const at = useRef(0)
  const places = useRef<Record<string, number>>({ ...visit().places })
  /** Set by a link that means the top of the page, whatever was left there. */
  const fresh = useRef(false)
  /** The album to have in view on a list that is come back to, and how far down the window it stood. */
  const last = useRef<{ id: string; at?: number } | null>(null)

  const arrive = useCallback((next: Route) => { if (next.screen === 'album') last.current = { id: next.id, at: shown.current.screen === 'albums' ? onList(next.id)?.getBoundingClientRect().top : undefined }; carried(shown.current, next, () => { shown.current = next; setRoute(next) }) }, [])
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
    const { id, at } = last.current
    last.current = null
    if (at === undefined) return onList(id)?.scrollIntoView?.({ block: 'nearest' })
    // Rows out of sight are only guessed at in height, so the place in pixels is near, and the album itself says the rest.
    const align = (again: number) => {
      const off = (onList(id)?.getBoundingClientRect().top ?? at) - at
      if (Math.abs(off) > 1) window.scrollBy?.({ top: off })
      if (again && here.current === r) requestAnimationFrame(() => align(again - 1))
    }
    align(3)
  }, [])
  return { route, go, swap, back, settle }
}
const onList = (id: string) => document.querySelector(`[data-album="${CSS.escape(id)}"]`)
/** Put a screen where it was, before it is painted, once there is something to scroll. */
export function useSettled(route: Route, ready: boolean, settle: (r: Route) => void) {
  useLayoutEffect(() => { if (ready) settle(route) }, [route, ready, settle])
}
