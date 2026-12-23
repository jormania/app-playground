import { useCallback, useEffect, useRef, useState } from 'react'

const calm = () => { try { return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false } catch { return false } }
const sections = () => [...document.querySelectorAll('[data-day]')]
/** The foot of what stays at the top while the page scrolls (`.ct-stick`). */
const line = () => document.querySelector('.ct-stick')?.offsetHeight ?? 0

/**
 * Which day of the list is under the week row, and a way to jump to one. A list marks each of its
 * day sections with `data-day="YYYY-MM-DD"`, and anything after the days with `data-day=""`.
 *
 * `active` follows the scroll: the last section whose top has reached the week row. A day jumped to
 * stays the active one until a finger, wheel or key moves the page again, because the last days of
 * a list can't always reach the top.
 *
 * `changed`: anything that redraws the list, so the marker is right before the first scroll.
 */
export function useDays({ on = true, changed } = {}) {
  const [active, setActive] = useState(null)
  const pinned = useRef(null)

  const look = useCallback(() => {
    const all = sections()
    if (!all.length) { setActive(null); return }
    if (pinned.current && all.some((s) => s.dataset.day === pinned.current)) { setActive(pinned.current); return }
    const edge = line() + 24
    let here = all[0]
    for (const s of all) { if (s.getBoundingClientRect().top <= edge) here = s; else break }
    setActive(here.dataset.day || null)
  }, [])

  useEffect(() => {
    if (!on) { setActive(null); return undefined }
    let frame = 0
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; look() }) }
    const letGo = () => { pinned.current = null }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    window.addEventListener('wheel', letGo, { passive: true })
    window.addEventListener('touchmove', letGo, { passive: true })
    window.addEventListener('keydown', letGo)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('wheel', letGo)
      window.removeEventListener('touchmove', letGo)
      window.removeEventListener('keydown', letGo)
    }
  }, [on, look])
  useEffect(() => { if (on) look() }, [on, look, changed])

  /** To that day, or a row marked `data-last` with it, or the first day after it that has anything. False if there is none. */
  const go = useCallback((day, { instant = false } = {}) => {
    const all = sections()
    const to = all.find((s) => s.dataset.day === day) ?? document.querySelector(`[data-last="${day}"]`) ?? all.find((s) => s.dataset.day > day)
    if (!to) return false
    pinned.current = to.dataset.day ?? null
    setActive(to.dataset.day ?? null)
    window.scrollTo?.({ top: Math.max(0, to.getBoundingClientRect().top + window.scrollY - line() - 10), behavior: instant || calm() ? 'instant' : 'smooth' })
    return true
  }, [])
  const top = useCallback(() => { pinned.current = null; window.scrollTo?.({ top: 0, behavior: calm() ? 'instant' : 'smooth' }) }, [])

  return { active, go, top }
}

/** `count` day keys from `today` ('YYYY-MM-DD'), in whole weeks, enough to reach `last`; 13 weeks at most. */
export function weeksFrom(today, last) {
  const [y, m, d] = today.split('-').map(Number)
  const out = []
  for (let i = 0; i < 91; i++) {
    const x = new Date(y, m - 1, d + i)
    const key = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
    if (i % 7 === 0 && i > 0 && !(last >= key)) break
    out.push(key)
  }
  return out
}
