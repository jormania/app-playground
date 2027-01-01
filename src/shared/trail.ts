/**
 * Where you are in an app of lists and pages, and how Back behaves. The address is the hash; each entry of the
 * browser's history carries its place in the trail (`at`), so the app knows, after a reload too, whether there is
 * anything of its own behind it. A page opened from a link has nothing: Back then goes to the list, in its place.
 *
 * Where each list was scrolled to, and whatever `keepFor` is given (a filter), last as long as the tab. The picture
 * of a thing (an album's sleeve, a book's cover) is carried from the list to its page and back, where the browser can.
 *
 * Liner Notes (app/nav.ts) and Marginalia are built on it: `trail({ … })` once a module, then its hooks.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

export interface TrailOptions<S extends string> {
  /** Where this visit is kept in sessionStorage. */
  key: string
  screens: readonly S[]
  /** The screen an address that says nothing leads to. */
  home: S
  /** The screen of one thing, and the list it belongs to. */
  item: S
  list: S
  /** `data-…` on the thing in its list, and on its picture; the value is its id. */
  itemAttr: string
  pictureAttr: string
  /** The picture's view-transition-name. */
  picture: string
}

export function trail<S extends string>({ key: VISIT, screens, home, item, list, itemAttr, pictureAttr, picture }: TrailOptions<S>) {
  type Route = { screen: S; id: string }
  const parse = (hash: string): Route => {
    const [, s = '', id = ''] = hash.replace(/^#/, '').split('/')
    let read = id
    try { read = decodeURIComponent(id) } catch { /* a half-copied link: as it is */ }
    return { screen: (screens as readonly string[]).includes(s) ? (s as S) : home, id: read }
  }
  const itemHash = (id: string) => `#/${item}/${encodeURIComponent(id)}`

  type Visit = { places?: Record<string, number>; [k: string]: unknown }
  const visit = (): Visit => { try { const v = JSON.parse(sessionStorage.getItem(VISIT) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
  const recall = (key: string): unknown => visit()[key]
  const keepFor = (key: string, value: unknown) => { try { sessionStorage.setItem(VISIT, JSON.stringify({ ...visit(), [key]: value })) } catch { /* private window: it lasts as long as the page */ } }

  /* ── the picture that goes along ─────────────────────────────────────────── */
  /** The picture of a thing on the page as it is drawn, if it can be seen. */
  function pictureOf(id: string): HTMLElement | null {
    const all = [...document.querySelectorAll<HTMLElement>(`[${pictureAttr}="${CSS.escape(id)}"]:not([data-shared])`)]
    // The largest: where a thing is drawn twice, the one in front.
    return all.filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }).sort((a, b) => b.clientWidth - a.clientWidth)[0] ?? null
  }
  /** From one page to the next with the picture carried over, where the browser can and motion is welcome. */
  function carried(from: Route, to: Route, draw: () => void) {
    const id = to.screen === item ? to.id : from.screen === item ? from.id : ''
    if (typeof document.startViewTransition !== 'function' || !id || from.screen === to.screen || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(); return }
    let tagged: HTMLElement | null = null
    const tag = () => { tagged = pictureOf(id); if (tagged) tagged.style.viewTransitionName = picture }
    const untag = () => { if (tagged) tagged.style.viewTransitionName = '' }
    if (to.screen === item) tag()
    const t = document.startViewTransition(() => { untag(); flushSync(draw); if (from.screen === item) tag() })
    t.finished.finally(untag)
    // Overtaken by another tap: that one is drawn all the same.
    t.ready.catch(() => {})
  }

  const placeOf = (r: Route): string => (r.screen === item ? '' : r.id ? `${r.screen}/${r.id}` : r.screen)
  const place = (): number | undefined => (history.state as { at?: number } | null)?.at
  const mark = (at: number, hash?: string) => history.replaceState({ ...(history.state ?? {}), at }, '', hash)

  /** The part of a page a link leads to, until that page is drawn. */
  let aim = ''
  const show = (id: string) => { const el = document.getElementById(id); (el?.closest('section') ?? el)?.scrollIntoView?.({ block: 'start', behavior: 'instant' }) }
  /** To one part of a page, by its id, wherever that page was left. */
  const lead = (hash: string, id: string) => { if (location.hash === hash) return show(id); aim = id; location.hash = hash }

  function useRoute() {
    const [route, setRoute] = useState(() => parse(location.hash))
    const here = useRef(route)
    const shown = useRef(route)
    const at = useRef(0)
    const places = useRef<Record<string, number>>({ ...visit().places })
    /** Set by a link that means the top of the page, whatever was left there. */
    const fresh = useRef(false)
    /** The thing to have in view on a list that is come back to, and how far down the window it stood. */
    const last = useRef<{ id: string; at?: number } | null>(null)

    const arrive = useCallback((next: Route) => { if (next.screen === item) last.current = { id: next.id, at: shown.current.screen === list ? onList(next.id)?.getBoundingClientRect().top : undefined }; carried(shown.current, next, () => { shown.current = next; setRoute(next) }) }, [])
    useEffect(() => {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
      at.current = place() ?? 0
      mark(at.current)
      const on = () => {
        const t = place()
        if (t === undefined) mark((at.current += 1)); else at.current = t
        arrive(parse(location.hash))
      }
      // A step back between two entries with one address changes no hash.
      const popped = () => { const t = place(); if (t !== undefined) at.current = t }
      const scrolled = () => { const k = placeOf(here.current); if (k) places.current[k] = window.scrollY }
      const leaving = () => keepFor('places', places.current)
      window.addEventListener('popstate', popped)
      window.addEventListener('hashchange', on)
      window.addEventListener('scroll', scrolled, { passive: true })
      window.addEventListener('pagehide', leaving)
      return () => { window.removeEventListener('popstate', popped); window.removeEventListener('hashchange', on); window.removeEventListener('scroll', scrolled); window.removeEventListener('pagehide', leaving) }
    }, [arrive])

    const go = useCallback((hash: string, top = false) => { fresh.current = top; if (location.hash === hash) window.scrollTo?.({ top: 0 }); location.hash = hash }, [])
    /** Another page in place of this one: stepping through the list leaves one step back to the list. `top`: from its beginning, whatever was left there. */
    const swap = useCallback((hash: string, top = false) => { fresh.current = top; mark(at.current, hash); arrive(parse(hash)) }, [arrive])
    const back = useCallback((to: string) => { if (at.current > 0) history.back(); else swap(to) }, [swap])

    /** Call once the screen is drawn. */
    const settle = useCallback((r: Route) => {
      // Only now: until it is drawn, what is scrolled is the page before.
      here.current = r
      if (fresh.current) last.current = null
      const top = fresh.current ? 0 : places.current[placeOf(r)] ?? 0
      fresh.current = false
      window.scrollTo?.({ top: r.screen === item ? 0 : top })
      if (aim) { const id = aim; aim = ''; last.current = null; return show(id) }
      if (r.screen !== list || !last.current) return
      const { id, at } = last.current
      last.current = null
      if (at === undefined) return onList(id)?.scrollIntoView?.({ block: 'nearest' })
      // Rows out of sight are only guessed at in height, so the place in pixels is near, and the thing itself says the rest.
      const align = (again: number) => {
        const off = (onList(id)?.getBoundingClientRect().top ?? at) - at
        if (Math.abs(off) > 1) window.scrollBy?.({ top: off })
        if (again && here.current === r) requestAnimationFrame(() => align(again - 1))
      }
      align(3)
    }, [])
    return { route, go, swap, back, settle }
  }
  const onList = (id: string) => document.querySelector(`[${itemAttr}="${CSS.escape(id)}"]`)
  /** Put a screen where it was, before it is painted, once there is something to scroll. */
  function useSettled(route: Route, ready: boolean, settle: (r: Route) => void) {
    useLayoutEffect(() => { if (ready) settle(route) }, [route, ready, settle])
  }
  return { parse, itemHash, recall, keepFor, lead, useRoute, useSettled }
}
