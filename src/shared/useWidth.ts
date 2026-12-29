import { useEffect, useRef, useState } from 'react'

/** How wide a drawing may be, so that it is drawn at its real size and not scaled. */
export function useWidth<T extends HTMLElement>(or: number) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(or)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const measure = () => { if (el.clientWidth) setWidth(el.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}
export const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
